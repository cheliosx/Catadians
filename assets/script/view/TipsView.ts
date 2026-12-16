import { _decorator, BlockInputEvents, Color } from "cc";
import { ViewObject } from "./ViewObject";
import { ViewUiUtil } from "./ViewUiUtil";

const { ccclass } = _decorator;

const COLOR_MASK = new Color(0, 0, 0, 170);
const COLOR_PANEL = new Color(30, 36, 56, 250);
const COLOR_PANEL_BORDER = new Color(126, 110, 210, 255);
const COLOR_TITLE = new Color(255, 255, 255, 255);
const COLOR_SUBTITLE = new Color(180, 190, 220, 255);
const COLOR_BTN = new Color(110, 86, 190, 255);
const COLOR_BTN_BORDER = new Color(178, 150, 255, 255);

/**
 * 通用弹窗占位视图（view/common/common_tips_view，功能模块 103，非单例，Spine=1）。
 * 作为顶层浮窗由 ViewManage.showTopViewObject 挂到 layer1；
 * 子节点顺序 [Dim, Panel]，ViewManage 会对第二个子节点（Panel）播放弹跳缩放动效。
 */
@ccclass("TipsView")
export class TipsView extends ViewObject {
    private _built = false;

    protected onLoad(): void {
        this.buildUi();
    }

    public getViewName(): string {
        return "common_tips";
    }

    private buildUi(): void {
        if (this._built) {
            return;
        }
        this._built = true;
        const size = ViewUiUtil.getSize(this.node);

        // 第一个子节点：全屏遮罩，拦截下层点击
        const dim = ViewUiUtil.createNode("Dim", this.node, size.width, size.height, 0, 0);
        ViewUiUtil.paintBox(dim, size.width, size.height, COLOR_MASK, null, 0);
        dim.addComponent(BlockInputEvents);

        // 第二个子节点：弹窗面板（ViewManage 的 Spine 动效作用对象）
        const panelWidth = 560;
        const panelHeight = 520;
        const panel = ViewUiUtil.createNode("Panel", this.node, panelWidth, panelHeight, 0, 0);
        ViewUiUtil.paintBox(panel, panelWidth, panelHeight, COLOR_PANEL, COLOR_PANEL_BORDER, 18);

        ViewUiUtil.createLabel(panel, "Title", "通用弹窗", 46, COLOR_TITLE, 0, 170, 480, 64, { bold: true });
        ViewUiUtil.createLabel(panel, "Subtitle", "TipsView 占位 · 功能模块 103", 26, COLOR_SUBTITLE, 0, 104, 480, 40);
        ViewUiUtil.createLabel(
            panel,
            "Info",
            "顶层浮窗挂载 layer1；Spine=1 触发通用弹跳缩放动效",
            22,
            COLOR_SUBTITLE,
            0,
            30,
            480,
            64,
            { wrap: true },
        );
        ViewUiUtil.createButton(
            panel,
            "CloseButton",
            "关闭",
            400,
            88,
            0,
            -150,
            COLOR_BTN,
            COLOR_BTN_BORDER,
            () => this.close(),
        );
    }
}
