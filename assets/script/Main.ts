import { _decorator, Component, ResolutionPolicy, view } from "cc";
import { DEV } from "cc/env";
import { _G } from "./global/G";
import { RFunctionId, _R } from "./global/R";
import { ViewManage } from "./view/ViewManage";

const { ccclass, property } = _decorator;

/**
 * 主场景入口（参考 card_client 的 Main）：
 * 1. 绑定 ViewManage 与全局入口；
 * 2. 按设计分辨率设置适配策略（竖版 750×1334）；
 * 3. 启动长加载界面读取 Excel 配置；
 * 4. 通过功能模块表 id（RFunctionId.home_view=101）经 ViewManage 打开主界面。
 */
@ccclass("Main")
export class Main extends Component {
    @property(ViewManage)
    public viewManage: ViewManage = null;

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

    /** 加载配置并通过 ViewManage 打开主界面 */
    private async load(): Promise<void> {
        if (!this.viewManage) {
            console.error("[Main] ViewManage 未绑定，请检查 Main 场景的 Main 组件属性");
            return;
        }
        this.viewManage.startLongLoad();
        this.viewManage.loadLongView.updateProgress(1, 3, "读取配置: ");

        const ok = await _G.load();
        if (!ok) {
            console.error("[Main] 配置数据载入失败");
            this.viewManage.loadLongView.updateProgress(3, 3, "配置载入失败 ");
            return;
        }
        console.log("[Main] 配置数据载入完成：(G_功能模块[function] 等)");
        this.viewManage.loadLongView.updateProgress(2, 3, "进入主界面: ");

        const homeView = await this.viewManage.showViewObject(RFunctionId.home_view, true);
        if (!homeView) {
            console.error("[Main] 打开主界面失败：功能模块 101 / view/home/home_view");
            this.viewManage.loadLongView.updateProgress(3, 3, "主界面打开失败 ");
            return;
        }
        homeView.show();
        this.viewManage.loadLongView.updateProgress(3, 3, "完成 ");
        if (this.viewManage.loadLongView && this.viewManage.loadLongView.node && this.viewManage.loadLongView.node.isValid) {
            this.viewManage.loadLongView.node.active = false;
        }
        console.log("[Main] 进入主界面完成:", homeView.getViewName());
    }
}
