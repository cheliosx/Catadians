import { _decorator, Color } from "cc";
import { ViewObject } from "./ViewObject";
import { ViewUiUtil } from "./ViewUiUtil";

const { ccclass } = _decorator;

const COLOR_BG = new Color(24, 30, 40, 255);
const COLOR_TITLE = new Color(255, 255, 255, 255);
const COLOR_SUBTITLE = new Color(170, 184, 214, 255);
const COLOR_BTN = new Color(180, 82, 72, 255);
const COLOR_BTN_BORDER = new Color(255, 150, 132, 255);

/**
 * 战斗界面占位视图（view/fight/fight_view，功能模块 102，非单例）。
 * 后续在此接入 FSimulator + FightStage。
 */
@ccclass("FightView")
export class FightView extends ViewObject {
    private _built = false;

    protected onLoad(): void {
        this.buildUi();
    }

    public getViewName(): string {
        return "fight_view";
    }

    private buildUi(): void {
        if (this._built) {
            return;
        }
        this._built = true;
        const size = ViewUiUtil.getSize(this.node);
        ViewUiUtil.paintBox(this.node, size.width, size.height, COLOR_BG, new Color(90, 70, 70, 255), 0);

        ViewUiUtil.createLabel(this.node, "Title", "战斗界面", 54, COLOR_TITLE, 0, 380, 640, 72, { bold: true });
        ViewUiUtil.createLabel(this.node, "Subtitle", "FightView 占位 · 功能模块 102", 28, COLOR_SUBTITLE, 0, 306, 640, 44);
        ViewUiUtil.createLabel(
            this.node,
            "Info",
            "后续在此挂载 FSimulator + FightStage（占位色块战斗表现）",
            24,
            COLOR_SUBTITLE,
            0,
            240,
            680,
            44,
        );
        ViewUiUtil.createButton(
            this.node,
            "BackButton",
            "返回主界面",
            460,
            96,
            0,
            -80,
            COLOR_BTN,
            COLOR_BTN_BORDER,
            () => this.close(),
        );
    }
}
