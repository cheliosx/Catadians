import { _decorator, Button, Color, Component, Label } from "cc";
import { formatCost, HomeSim } from "../../game/home/HomeSim";
import type { BuildingState } from "../../game/home/HomeSim";

const { ccclass, property } = _decorator;

const COLOR_SOFT = new Color(224, 234, 246, 255);
const COLOR_YELLOW = new Color(255, 224, 120, 255);
const COLOR_RED = new Color(255, 130, 118, 255);

/**
 * 建筑信息面板（挂载于 home_building_panel 预制体根节点）：
 * 点击地图上的建筑后弹出，展示名称/等级/描述/当前等级属性/升级费用，并提供升级与关闭按钮。
 */
@ccclass("BuildingPanelView")
export class BuildingPanelView extends Component {
    @property(Label)
    public titleLabel: Label = null;

    @property(Label)
    public levelLabel: Label = null;

    @property(Label)
    public descLabel: Label = null;

    @property(Label)
    public statsLabel: Label = null;

    @property(Label)
    public costLabel: Label = null;

    @property(Button)
    public upgradeButton: Button = null;

    @property(Label)
    public upgradeLabel: Label = null;

    @property(Button)
    public closeButton: Button = null;

    /** 点击升级回调（由 HomeView 设置） */
    public onUpgrade: (() => void) | null = null;
    /** 点击关闭回调（由 HomeView 设置） */
    public onClose: (() => void) | null = null;

    private _buildingId: string | null = null;
    private _bound = false;

    public get buildingId(): string | null {
        return this._buildingId;
    }

    protected onLoad(): void {
        this.bindButtons();
    }

    private bindButtons(): void {
        if (this._bound) {
            return;
        }
        this._bound = true;
        if (this.upgradeButton) {
            this.upgradeButton.node.on(Button.EventType.CLICK, this.handleUpgrade, this);
        }
        if (this.closeButton) {
            this.closeButton.node.on(Button.EventType.CLICK, this.handleClose, this);
        }
    }

    /** 打开并显示指定建筑的信息 */
    public showFor(sim: HomeSim, buildingId: string): void {
        this.bindButtons();
        this._buildingId = buildingId;
        this.node.active = true;
        this.refresh(sim);
    }

    public hide(): void {
        this._buildingId = null;
        this.node.active = false;
    }

    /** 刷新面板内容（升级、资源变化、城堡受损时调用） */
    public refresh(sim: HomeSim): void {
        if (!this._buildingId) {
            return;
        }
        const building = sim.findBuilding(this._buildingId);
        if (!building) {
            this.hide();
            return;
        }
        if (this.titleLabel) {
            this.titleLabel.string = building.name;
        }
        if (this.levelLabel) {
            this.levelLabel.string = `Lv.${building.level}/${building.maxLevel}`;
        }
        if (this.descLabel) {
            this.descLabel.string = building.desc;
        }
        if (this.statsLabel) {
            this.statsLabel.string = this.buildStatsText(sim, building);
        }

        const cost = sim.getUpgradeCost(building.id);
        if (!cost) {
            if (this.costLabel) {
                this.costLabel.string = "已达最高等级";
                this.costLabel.color = COLOR_YELLOW;
            }
            if (this.upgradeLabel) {
                this.upgradeLabel.string = "满级";
            }
            if (this.upgradeButton) {
                this.upgradeButton.interactable = false;
            }
        } else {
            const affordable = sim.canAfford(cost);
            if (this.costLabel) {
                this.costLabel.string = `升级费用：${formatCost(cost)}`;
                this.costLabel.color = affordable ? COLOR_SOFT : COLOR_RED;
            }
            if (this.upgradeLabel) {
                this.upgradeLabel.string = "升级";
            }
            if (this.upgradeButton) {
                this.upgradeButton.interactable = true;
            }
        }
    }

    private buildStatsText(sim: HomeSim, building: BuildingState): string {
        const stats = building.stats;
        const lines: string[] = [];
        if (building.code === "castle") {
            lines.push(`城堡耐久：${Math.ceil(sim.castleHp)}/${sim.castleMaxHp}`);
            lines.push(`防御：${stats.defense}`);
        } else {
            if (stats.hp > 0) {
                lines.push(`耐久：${stats.hp}`);
            }
            if (stats.defense > 0) {
                lines.push(`防御：${stats.defense}`);
            }
        }
        if (stats.attackPower > 0) {
            lines.push(`攻击力：${stats.attackPower}`);
        }
        if (stats.produceWood > 0) {
            lines.push(`木材产出：+${stats.produceWood}/秒`);
        }
        if (stats.produceOre > 0) {
            lines.push(`矿石产出：+${stats.produceOre}/秒`);
        }
        if (stats.produceFood > 0) {
            lines.push(`食物产出：+${stats.produceFood}/秒`);
        }
        if (stats.popCap > 0) {
            lines.push(`人口上限：${stats.popCap}`);
        }
        const levels = sim.config.buildingByCode.get(building.code) || [];
        const next = levels.find((row) => row.level === building.level + 1);
        if (next) {
            const diffs: string[] = [];
            if (next.hp > stats.hp) {
                diffs.push(`${building.code === "castle" ? "城堡耐久" : "耐久"} ${stats.hp}→${next.hp}`);
            }
            if (next.defense > stats.defense) {
                diffs.push(`防御 ${stats.defense}→${next.defense}`);
            }
            if (next.attackPower > stats.attackPower) {
                diffs.push(`攻击力 ${stats.attackPower}→${next.attackPower}`);
            }
            if (next.produceWood > stats.produceWood) {
                diffs.push(`木材产出 +${next.produceWood}/秒`);
            }
            if (next.produceOre > stats.produceOre) {
                diffs.push(`矿石产出 +${next.produceOre}/秒`);
            }
            if (next.produceFood > stats.produceFood) {
                diffs.push(`食物产出 +${next.produceFood}/秒`);
            }
            if (next.popCap > stats.popCap) {
                diffs.push(`人口上限 ${stats.popCap}→${next.popCap}`);
            }
            if (diffs.length > 0) {
                lines.push("下一级：");
                for (const diff of diffs) {
                    lines.push(diff);
                }
            }
        }
        return lines.filter((line) => line.length > 0).join("\n");
    }

    private handleUpgrade(): void {
        if (this.onUpgrade) {
            this.onUpgrade();
        }
    }

    private handleClose(): void {
        if (this.onClose) {
            this.onClose();
        }
    }
}
