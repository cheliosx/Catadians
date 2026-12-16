import { _decorator, BlockInputEvents, Color, Component, Graphics, Label, Node } from "cc";
import { ViewUiUtil } from "./ViewUiUtil";

const { ccclass } = _decorator;

const COLOR_BG = new Color(18, 22, 32, 255);
const COLOR_BAR_BG = new Color(50, 58, 80, 255);
const COLOR_BAR_FILL = new Color(70, 150, 255, 255);
const COLOR_TITLE = new Color(255, 255, 255, 255);
const COLOR_SUBTITLE = new Color(170, 184, 214, 255);
const COLOR_TIP = new Color(255, 190, 110, 255);
const COLOR_ERROR = new Color(255, 112, 102, 255);
const COLOR_BTN = new Color(64, 132, 235, 255);
const COLOR_BTN_BORDER = new Color(120, 178, 255, 255);

/**
 * 进度条长加载界面（参考 card_client 的 LongLoadView，占位实现）。
 * 节点需位于 Canvas 下并铺满屏幕；init() 重置进度，updateProgress() 更新进度条与提示文本，
 * showError() 显示错误信息与「重试」按钮（用于登录/配置请求失败场景）。
 */
@ccclass("LongLoadView")
export class LongLoadView extends Component {
    private static readonly BAR_WIDTH = 520;
    private static readonly BAR_HEIGHT = 16;
    private static readonly BAR_Y = -140;

    private _progress = 0;
    private _built = false;
    private _tipLabel: Label | null = null;
    private _retryNode: Node | null = null;
    private _width = 750;
    private _height = 1334;

    protected onLoad(): void {
        this.build();
    }

    /** 重置进度显示 */
    public init(): void {
        this.build();
        this._progress = 0;
        this.hideRetry();
        if (this._tipLabel) {
            this._tipLabel.color = COLOR_TIP;
        }
        this.refresh("");
    }

    /**
     * 更新进度条
     * @param finished 当前完成量
     * @param total 总量
     * @param tips 提示前缀文本
     */
    public updateProgress(finished: number, total: number, tips: string): void {
        this.build();
        const ratio = total > 0 ? Math.max(0, Math.min(1, finished / total)) : 0;
        this._progress = Math.max(this._progress, ratio);
        this.hideRetry();
        if (this._tipLabel) {
            this._tipLabel.color = COLOR_TIP;
        }
        this.refresh(tips || "");
    }

    /** 显示错误信息与重试按钮 */
    public showError(message: string, onRetry: () => void): void {
        this.build();
        if (this._tipLabel) {
            this._tipLabel.color = COLOR_ERROR;
            this._tipLabel.string = message;
        }
        if (!this._retryNode) {
            this._retryNode = ViewUiUtil.createButton(
                this.node,
                "RetryButton",
                "重试",
                240,
                76,
                0,
                -270,
                COLOR_BTN,
                COLOR_BTN_BORDER,
                () => {
                    this.hideRetry();
                    onRetry();
                },
                28,
            );
        }
        this._retryNode.active = true;
    }

    private hideRetry(): void {
        if (this._retryNode && this._retryNode.isValid) {
            this._retryNode.active = false;
        }
    }

    private build(): void {
        if (this._built) {
            return;
        }
        this._built = true;
        const size = ViewUiUtil.getSize(this.node);
        this._width = size.width;
        this._height = size.height;

        this.node.addComponent(BlockInputEvents);
        ViewUiUtil.createLabel(this.node, "Title", "猫星人", 52, COLOR_TITLE, 0, 150, 520, 72, { bold: true });
        ViewUiUtil.createLabel(this.node, "Subtitle", "正在进入星球...", 26, COLOR_SUBTITLE, 0, 86, 520, 40);
        this._tipLabel = ViewUiUtil.createLabel(this.node, "Tip", "", 24, COLOR_TIP, 0, LongLoadView.BAR_Y - 50, 620, 76, {
            wrap: true,
        });
        this.redraw();
    }

    private refresh(tips: string): void {
        if (this._tipLabel) {
            this._tipLabel.string = `${tips}${Math.round(this._progress * 100)}%`;
        }
        this.redraw();
    }

    private redraw(): void {
        const graphics = this.node.getComponent(Graphics) || this.node.addComponent(Graphics);
        graphics.clear();
        // 全屏底色
        graphics.fillColor = COLOR_BG;
        graphics.rect(-this._width / 2, -this._height / 2, this._width, this._height);
        graphics.fill();

        // 进度条底槽
        const barX = -LongLoadView.BAR_WIDTH / 2;
        graphics.fillColor = COLOR_BAR_BG;
        graphics.roundRect(barX, LongLoadView.BAR_Y, LongLoadView.BAR_WIDTH, LongLoadView.BAR_HEIGHT, 8);
        graphics.fill();

        // 当前进度
        const fillWidth = LongLoadView.BAR_WIDTH * this._progress;
        if (fillWidth > 0) {
            graphics.fillColor = COLOR_BAR_FILL;
            graphics.roundRect(barX, LongLoadView.BAR_Y, fillWidth, LongLoadView.BAR_HEIGHT, Math.min(8, fillWidth / 2));
            graphics.fill();
        }
    }
}
