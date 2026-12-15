import { _decorator, Color, Component, Graphics, HorizontalTextAlignment, Label, Node, UITransform, VerticalTextAlignment } from "cc";
import type { FUnit } from "../core/unit/FUnit";
import type { IUnitRenderer } from "./IUnitRenderer";

const { ccclass } = _decorator;

/**
 * 单位占位渲染器：色块 + 文字（后续由 SpineUnitRenderer 替换）。
 *
 * 显示内容：
 * - 色块：按单位类型着色（见图例），死亡后变灰；
 * - 色块上方：血量条（底槽 + 当前比例）；
 * - 文字：第一行名字，第二行 血量/上限，第三行 AI 状态 id（idle/move/attack/hit/stun/dead）。
 *
 * 该组件只读取逻辑单位字段，不向逻辑层写入任何数据。
 */
@ccclass("BlockUnitRenderer")
export class BlockUnitRenderer extends Component implements IUnitRenderer {
    /** 血条高度（像素） */
    private static readonly HP_BAR_HEIGHT = 4;

    private _unit: FUnit | null = null;
    private _graphics: Graphics | null = null;
    private _label: Label | null = null;
    /** 上次绘制签名：值不变时跳过重绘（性能） */
    private _lastSignature = "";

    init(unit: FUnit): void {
        this._unit = unit;

        this._graphics = this.node.addComponent(Graphics);

        const labelNode = new Node("Text");
        labelNode.parent = this.node;
        labelNode.layer = this.node.layer;
        labelNode.setPosition(0, 30, 0);
        const uiTransform = labelNode.addComponent(UITransform);
        uiTransform.setContentSize(140, 46);

        const label = labelNode.addComponent(Label);
        label.fontSize = 12;
        label.lineHeight = 14;
        label.horizontalAlign = HorizontalTextAlignment.CENTER;
        label.verticalAlign = VerticalTextAlignment.CENTER;
        label.color = new Color(255, 255, 255, 255);
        this._label = label;

        this.sync(unit);
    }

    sync(unit: FUnit): void {
        if (!unit) {
            return;
        }
        this._unit = unit;

        // 位置（逻辑坐标直接映射到节点坐标；若后续使用等距投影，只改这一行即可）
        this.node.setPosition(unit.pos.x, unit.pos.y, 0);

        const signature = `${Math.ceil(unit.hp)}|${unit.maxHp}|${unit.stateId}|${unit.kind}|${unit.group}`;
        if (signature === this._lastSignature) {
            return;
        }
        this._lastSignature = signature;

        this.draw(unit);
        if (this._label) {
            this._label.string = `${unit.unitName}\n${Math.max(0, Math.ceil(unit.hp))}/${unit.maxHp} [${unit.stateId}]`;
        }
    }

    dispose(): void {
        if (this.node && this.node.isValid) {
            this.node.destroy();
        }
    }

    /** 绘制色块、血条、状态标记 */
    private draw(unit: FUnit): void {
        const g = this._graphics;
        if (!g) {
            return;
        }
        g.clear();

        const half = BlockUnitRenderer.getHalfSize(unit);
        const bodyColor = BlockUnitRenderer.getBodyColor(unit);

        // 主体色块
        g.fillColor = bodyColor;
        g.rect(-half, -half, half * 2, half * 2);
        g.fill();

        // 状态标记：眩晕/受击时给外框描白边（逻辑状态 → 视觉反馈）
        if (unit.stateId === "stun" || unit.stateId === "hit") {
            g.strokeColor = new Color(255, 255, 255, 220);
            g.lineWidth = 2;
            g.rect(-half - 2, -half - 2, half * 2 + 4, half * 2 + 4);
            g.stroke();
        }

        // 血条：底槽 + 按比例填充
        const barWidth = half * 2 + 6;
        const barHeight = BlockUnitRenderer.HP_BAR_HEIGHT;
        const barX = -barWidth / 2;
        const barY = half + 4;

        g.fillColor = new Color(25, 25, 25, 200);
        g.rect(barX, barY, barWidth, barHeight);
        g.fill();

        const ratio = Math.max(0, Math.min(1, unit.hp / Math.max(1, unit.maxHp)));
        if (ratio > 0) {
            g.fillColor = unit.group === 0 ? new Color(90, 220, 130, 255) : new Color(240, 90, 80, 255);
            g.rect(barX, barY, barWidth * ratio, barHeight);
            g.fill();
        }
    }

    /** 色块半边长：基地 > 炮塔 > 其他 */
    private static getHalfSize(unit: FUnit): number {
        if (unit.kind === "base") {
            return 28;
        }
        if (unit.kind === "tower") {
            return 18;
        }
        return 13;
    }

    /**
     * 色块配色规则（占位阶段图例）：
     * - 死亡：灰；
     * - 英雄：蓝；炮塔：紫；基地：金；宠物：青；
     * - 怪物：红（血量低于 30% 时变暗红，方便一眼看出残血）。
     */
    private static getBodyColor(unit: FUnit): Color {
        if (!unit.alive || unit.hp <= 0) {
            return new Color(110, 110, 110, 255);
        }
        switch (unit.kind) {
            case "hero":
                return new Color(70, 150, 255, 255);
            case "tower":
                return new Color(160, 120, 255, 255);
            case "base":
                return new Color(255, 200, 80, 255);
            case "pet":
                return new Color(80, 210, 210, 255);
            case "monster":
            default:
                return unit.hp / unit.maxHp < 0.3
                    ? new Color(150, 50, 50, 255)
                    : new Color(235, 95, 95, 255);
        }
    }
}
