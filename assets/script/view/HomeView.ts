import { _decorator, Color } from "cc";
import { RFunctionId } from "../global/R";
import { ViewObject } from "./ViewObject";
import { ViewUiUtil } from "./ViewUiUtil";

const { ccclass } = _decorator;

const COLOR_BG = new Color(28, 34, 52, 255);
const COLOR_TITLE = new Color(255, 255, 255, 255);
const COLOR_SUBTITLE = new Color(170, 184, 214, 255);
const COLOR_BTN_PRIMARY = new Color(64, 132, 235, 255);
const COLOR_BTN_PRIMARY_BORDER = new Color(120, 178, 255, 255);
const COLOR_BTN_SECONDARY = new Color(110, 86, 190, 255);
const COLOR_BTN_SECONDARY_BORDER = new Color(178, 150, 255, 255);

/**
 * 主界面占位视图（view/home/home_view，功能模块 101，单例）。
 * 代码构建占位 UI：通过 ViewManage 打开战斗界面（102，常规层）与通用弹窗（103，顶层浮窗），
 * 用于验证场景管理与功能模块表链路。
 */
@ccclass("HomeView")
export class HomeView extends ViewObject {
    private _built = false;

    protected onLoad(): void {
        this.buildUi();
    }

    public getViewName(): string {
        return "home_view";
    }

    private buildUi(): void {
        if (this._built) {
            return;
        }
        this._built = true;
        const size = ViewUiUtil.getSize(this.node);
        ViewUiUtil.paintBox(this.node, size.width, size.height, COLOR_BG, new Color(70, 86, 124, 255), 0);

        ViewUiUtil.createLabel(this.node, "Title", "猫星人 · 主界面", 54, COLOR_TITLE, 0, 380, 640, 72, { bold: true });
        ViewUiUtil.createLabel(this.node, "Subtitle", "HomeView 占位 · 功能模块 101", 28, COLOR_SUBTITLE, 0, 306, 640, 44);
        ViewUiUtil.createLabel(
            this.node,
            "Info",
            "场景管理：ViewManage / ViewObject · 配置表 G_功能模块[function]",
            22,
            COLOR_SUBTITLE,
            0,
            250,
            680,
            40,
        );

        ViewUiUtil.createButton(
            this.node,
            "FightButton",
            "进入战斗界面 (102)",
            500,
            96,
            0,
            60,
            COLOR_BTN_PRIMARY,
            COLOR_BTN_PRIMARY_BORDER,
            () => this.openFightView(),
        );
        ViewUiUtil.createButton(
            this.node,
            "TipsButton",
            "打开通用弹窗 (103)",
            500,
            96,
            0,
            -70,
            COLOR_BTN_SECONDARY,
            COLOR_BTN_SECONDARY_BORDER,
            () => this.openTipsView(),
        );
        ViewUiUtil.createLabel(
            this.node,
            "Footer",
            "Cocos Creator 3.8.7 · 设计分辨率 750×1334 · 占位显示层",
            22,
            COLOR_SUBTITLE,
            0,
            -520,
            680,
            36,
        );
    }

    /** 打开战斗界面，并把当前主界面作为上级界面（关闭战斗界面时恢复显示） */
    private async openFightView(): Promise<void> {
        if (!this.viewManage) {
            return;
        }
        const view = await this.viewManage.showViewObject(RFunctionId.fight_view, true);
        if (view) {
            view.show(this);
        }
    }

    /** 打开通用弹窗（挂载 layer1 顶层浮窗），不隐藏主界面 */
    private async openTipsView(): Promise<void> {
        if (!this.viewManage) {
            return;
        }
        const view = await this.viewManage.showTopViewObject(RFunctionId.common_tips, true);
        if (view) {
            view.show();
        }
    }
}
