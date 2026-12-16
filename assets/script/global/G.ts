import { ViewManage } from "../view/ViewManage";
import type { LoginResponse } from "../../../extensions/catstar-sdk/assets/core";
import { ExcelDataEx } from "./ExcelDataEx";

/**
 * 全局数据入口（参考 card_client 的 _G）：
 * - viewManage：当前场景的窗口管理器；
 * - excel：ExcelToGame 导出的配置表集合（含 G_功能模块[function] 功能模块表）；
 * - userData：登录成功后的账号会话信息；
 * - load()：载入全部配置表（Main 启动时调用一次）。
 */
export class G {
    /** 屏幕的一半，用于屏幕坐标与 UI 布局换算 */
    public halfWidth: number = 375;
    public halfHeight: number = 667;

    public viewManage: ViewManage | null = null;

    /** 登录成功返回的账号会话（accessId / secret / nickname 等） */
    public userData: LoginResponse | null = null;

    /** 系统数据（来源表格） */
    public readonly excel: ExcelDataEx = new ExcelDataEx();

    private _isInit = false;

    public async load(): Promise<boolean> {
        if (this._isInit) {
            return true;
        }
        this._isInit = await this.excel.load();
        return this._isInit;
    }
}

export const _G = new G();
