import { _decorator, BlockInputEvents, Color, Component, Graphics } from "cc";
import { ViewUiUtil } from "./ViewUiUtil";

const { ccclass } = _decorator;

/**
 * 短暂加载界面（参考 card_client 的 ShortLoadView，占位实现）。
 * show() 显示等待遮罩，close() 隐藏；ViewManage 在动态加载/实例化预制体期间调用。
 */
@ccclass("ShortLoadView")
export class ShortLoadView extends Component {
    private _built = false;

    protected onLoad(): void {
        this.build();
        this.node.active = false;
    }

    public show(): void {
        this.build();
        this.node.active = true;
    }

    public close(): void {
        if (this.node && this.node.isValid) {
            this.node.active = false;
        }
    }

    private build(): void {
        if (this._built) {
            return;
        }
        this._built = true;
        const size = ViewUiUtil.getSize(this.node);
        this.node.addComponent(BlockInputEvents);

        const graphics = this.node.getComponent(Graphics) || this.node.addComponent(Graphics);
        graphics.clear();
        graphics.fillColor = new Color(0, 0, 0, 140);
        graphics.rect(-size.width / 2, -size.height / 2, size.width, size.height);
        graphics.fill();

        // 面板
        graphics.fillColor = new Color(26, 30, 46, 240);
        graphics.roundRect(-160, -50, 320, 100, 14);
        graphics.fill();
        graphics.lineWidth = 3;
        graphics.strokeColor = new Color(96, 120, 178, 255);
        graphics.roundRect(-160, -50, 320, 100, 14);
        graphics.stroke();

        ViewUiUtil.createLabel(this.node, "LoadingLabel", "加载中...", 30, new Color(240, 244, 255, 255), 0, 0, 280, 60, { bold: true });
    }
}
