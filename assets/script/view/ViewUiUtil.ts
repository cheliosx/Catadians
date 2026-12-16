import { _decorator, Button, Color, Component, Graphics, HorizontalTextAlignment, Label, Node, UITransform, VerticalTextAlignment, view } from "cc";

const { ccclass } = _decorator;

export interface UiLabelOptions {
    bold?: boolean;
    wrap?: boolean;
    shrink?: boolean;
    align?: HorizontalTextAlignment;
}

/**
 * 视图占位 UI 构建工具（代码构建 Graphics + Label + Button，不依赖美术资源）。
 * 参考 LoginPanel 的占位风格，供 Main 场景与占位视图复用。
 */
export class ViewUiUtil {
    public static createNode(name: string, parent: Node, width: number, height: number, x: number = 0, y: number = 0): Node {
        const node = new Node(name);
        node.layer = parent.layer;
        const ui = node.addComponent(UITransform);
        ui.setContentSize(width, height);
        node.parent = parent;
        node.setPosition(x, y, 0);
        return node;
    }

    /** 在已入场景的节点上绘制矩形（可选圆角与描边） */
    public static paintBox(node: Node, width: number, height: number, fill: Color, border: Color | null = null, radius: number = 0): Graphics {
        const graphics = node.getComponent(Graphics) || node.addComponent(Graphics);
        graphics.clear();
        graphics.fillColor = fill;
        if (radius > 0) {
            graphics.roundRect(-width / 2, -height / 2, width, height, radius);
        } else {
            graphics.rect(-width / 2, -height / 2, width, height);
        }
        graphics.fill();
        if (border) {
            graphics.lineWidth = 3;
            graphics.strokeColor = border;
            if (radius > 0) {
                graphics.roundRect(-width / 2, -height / 2, width, height, radius);
            } else {
                graphics.rect(-width / 2, -height / 2, width, height);
            }
            graphics.stroke();
        }
        return graphics;
    }

    public static createLabel(
        parent: Node,
        name: string,
        text: string,
        fontSize: number,
        color: Color,
        x: number,
        y: number,
        width: number,
        height: number,
        opts?: UiLabelOptions,
    ): Label {
        const node = this.createNode(name, parent, width, height, x, y);
        const label = node.addComponent(Label);
        label.string = text;
        label.fontSize = fontSize;
        label.lineHeight = Math.ceil(fontSize * 1.3);
        label.color = color;
        label.horizontalAlign = opts && opts.align !== undefined ? opts.align : HorizontalTextAlignment.CENTER;
        label.verticalAlign = VerticalTextAlignment.CENTER;
        label.enableWrapText = !!(opts && opts.wrap);
        label.overflow = opts && opts.shrink ? Label.Overflow.SHRINK : Label.Overflow.CLAMP;
        if (opts && opts.bold) {
            label.isBold = true;
        }
        return label;
    }

    public static createButton(
        parent: Node,
        name: string,
        text: string,
        width: number,
        height: number,
        x: number,
        y: number,
        fill: Color,
        border: Color,
        onClick: () => void,
        fontSize: number = 30,
    ): Node {
        const node = this.createNode(name, parent, width, height, x, y);
        this.paintBox(node, width, height, fill, border, 12);
        const button = node.addComponent(Button);
        button.transition = Button.Transition.NONE;
        this.createLabel(node, `${name}Label`, text, fontSize, new Color(255, 255, 255, 255), 0, 0, width - 16, height, { bold: true, shrink: true });
        node.on(Button.EventType.CLICK, onClick);
        return node;
    }

    /** 取界面节点尺寸（未设置时回退到屏幕可见尺寸） */
    public static getSize(node: Node): { width: number; height: number } {
        const ui = node.getComponent(UITransform);
        if (ui && ui.width > 0 && ui.height > 0) {
            return { width: ui.width, height: ui.height };
        }
        const visible = view.getVisibleSize();
        return { width: visible.width, height: visible.height };
    }
}
