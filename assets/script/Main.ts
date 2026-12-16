import { _decorator, Component, ResolutionPolicy, view } from "cc";
import { DEV } from "cc/env";
import { ErrorCode, sdk } from "../../extensions/catstar-sdk/assets";
import { _G } from "./global/G";
import { RFunctionId, _R } from "./global/R";
import { ViewManage } from "./view/ViewManage";

const { ccclass, property } = _decorator;

/**
 * 主场景入口（参考 card_client 的 Main）：
 * 1. 绑定 ViewManage 与全局入口；
 * 2. 按设计分辨率设置适配策略（竖版 750×1334）；
 * 3. 启动长加载界面读取 Excel 配置；
 * 4. 通过 SDK 登录（测试环境弹出账号密码登录界面，登录失败可重试）；
 * 5. 登录成功后通过功能模块表 id（RFunctionId.home_view=101）经 ViewManage 打开主界面。
 */
@ccclass("Main")
export class Main extends Component {
    @property(ViewManage)
    public viewManage: ViewManage = null;

    private _loading = false;

    protected onLoad(): void {
        _G.viewManage = this.viewManage;
        if (DEV && typeof window !== "undefined") {
            (window as any)._G = _G;
            (window as any)._R = _R;
        }

        const size = view.getVisibleSize();
        _G.halfWidth = size.width / 2;
        _G.halfHeight = size.height / 2;
        const ratio = size.height / size.width;
        view.setResolutionPolicy(ratio > 1.7 ? ResolutionPolicy.FIXED_WIDTH : ResolutionPolicy.FIXED_HEIGHT);
    }

    protected start(): void {
        this.load();
    }

    /** 加载配置 → 登录 → 通过 ViewManage 打开主界面 */
    private async load(): Promise<void> {
        if (!this.viewManage) {
            console.error("[Main] ViewManage 未绑定，请检查 Main 场景的 Main 组件属性");
            return;
        }
        if (this._loading) {
            return;
        }
        this._loading = true;
        try {
            this.viewManage.startLongLoad();
            this.viewManage.loadLongView.updateProgress(1, 4, "读取配置: ");

            const ok = await _G.load();
            if (!ok) {
                console.error("[Main] 配置数据载入失败");
                this.viewManage.loadLongView.showError("配置数据载入失败", () => this.load());
                return;
            }
            console.log("[Main] 配置数据载入完成：(G_功能模块[function] 等)");

            // 登录：先请求服务器配置，测试环境弹出账号密码登录界面，登录成功返回会话
            this.viewManage.loadLongView.updateProgress(2, 4, "登录账号: ");
            const loginResult = await sdk.login();
            if (loginResult.code !== ErrorCode.SUCCESS || !loginResult.data) {
                const reason = loginResult.message || `错误码 ${loginResult.code}`;
                console.error("[Main] 登录失败:", loginResult.code, reason);
                this.viewManage.loadLongView.showError(`登录失败：${reason}`, () => this.load());
                return;
            }
            _G.userData = loginResult.data;
            console.log("[Main] 登录成功:", _G.userData.nickname, "渠道:", _G.userData.channel);

            this.viewManage.loadLongView.updateProgress(3, 4, "进入主界面: ");
            const homeView = await this.viewManage.showViewObject(RFunctionId.home_view, true);
            if (!homeView) {
                console.error("[Main] 打开主界面失败：功能模块 101 / view/home/home_view");
                this.viewManage.loadLongView.showError("打开主界面失败", () => this.load());
                return;
            }
            homeView.show();
            this.viewManage.loadLongView.updateProgress(4, 4, "完成 ");
            if (this.viewManage.loadLongView && this.viewManage.loadLongView.node && this.viewManage.loadLongView.node.isValid) {
                this.viewManage.loadLongView.node.active = false;
            }
            console.log("[Main] 进入主界面完成:", homeView.getViewName());
        } finally {
            this._loading = false;
        }
    }
}
