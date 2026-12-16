import { _decorator, Button, Color, Component, Label, Node, Sprite, UITransform, Widget } from "cc";
import { HomeSim, RESOURCE_LABELS, RESOURCE_ORDER, ResourceType } from "../../game/home/HomeSim";
import { _G } from "../../global/G";

const { ccclass, property } = _decorator;

const COLOR_YELLOW = new Color(255, 224, 120, 255);
const COLOR_RED = new Color(255, 120, 102, 255);
const COLOR_GOLD = new Color(255, 214, 96, 255);
const COLOR_DARK = new Color(250, 250, 250, 255);

/**
 * 主界面 HUD（挂载于 home_hud 预制体根节点）：
 * 顶部显示头像等级、昵称、波次进度与四项资源；底部显示入侵倒计时、战斗按钮与提示 Toast。
 * 数值刷新完全由 HomeSim 状态驱动，按钮行为通过回调交给 HomeView 处理。
 */
@ccclass("HomeHudView")
export class HomeHudView extends Component {
    @property(Node)
    public topNode: Node = null;

    @property(Node)
    public bottomNode: Node = null;

    @property(Node)
    public topBg: Node = null;

    @property(Node)
    public bottomBg: Node = null;

    @property(Label)
    public levelLabel: Label = null;

    @property(Label)
    public heroNameLabel: Label = null;

    @property(Label)
    public waveLabel: Label = null;

    @property(Sprite)
    public waveFill: Sprite = null;

    @property(Label)
    public woodLabel: Label = null;

    @property(Label)
    public oreLabel: Label = null;

    @property(Label)
    public foodLabel: Label = null;

    @property(Label)
    public goldLabel: Label = null;

    @property(Label)
    public countdownLabel: Label = null;

    @property(Node)
    public battleButtonNode: Node = null;

    @property(Node)
    public tipNode: Node = null;

    @property(Label)
    public tipLabel: Label = null;

    /** 点击「战斗」按钮回调（由 HomeView 设置） */
    public onBattleClick: (() => void) | null = null;

    private _tipLeft = 0;
    private _elapsed = 0;
    private _invasion = false;
    private _resourceLabels: Partial<Record<ResourceType, Label>> = {};

    protected onLoad(): void {
        this._resourceLabels = {
            wood: this.woodLabel,
            ore: this.oreLabel,
            food: this.foodLabel,
            gold: this.goldLabel,
        };
        if (this.battleButtonNode) {
            this.battleButtonNode.on(Button.EventType.CLICK, this.handleBattleClick, this);
        }
        if (this.tipNode) {
            this.tipNode.active = false;
        }
    }

    /** 按真实可见尺寸适配 HUD：根节点铺满屏幕，背景条横向拉伸铺满 */
    public fit(width: number, height: number): void {
        const ui = this.node.getComponent(UITransform);
        if (ui) {
            ui.setContentSize(width, height);
        }
        if (this.topBg && this.topBg.getComponent(UITransform)) {
            this.topBg.getComponent(UITransform)!.setContentSize(width, 170);
        }
        if (this.bottomBg && this.bottomBg.getComponent(UITransform)) {
            this.bottomBg.getComponent(UITransform)!.setContentSize(width, 300);
        }
        for (const node of [this.topNode, this.bottomNode, this.tipNode]) {
            const widget = node ? node.getComponent(Widget) : null;
            if (widget) {
                widget.updateAlignment();
            }
        }
    }

    /** 根据 HomeSim 状态刷新全部 HUD 文本与进度条 */
    public refresh(sim: HomeSim, nickname: string): void {
        for (const res of RESOURCE_ORDER) {
            const label = this._resourceLabels[res];
            if (label) {
                label.string = `${Math.floor(sim.resources[res])}`;
            }
        }
        if (this.levelLabel) {
            this.levelLabel.string = `Lv.${sim.hero.level}`;
        }
        if (this.heroNameLabel) {
            const nick = nickname || "村长";
            this.heroNameLabel.string = nick.length > 6 ? `${nick.slice(0, 6)}…` : nick;
        }
        if (this.waveLabel) {
            this.waveLabel.string = `波次 ${sim.wave}/${sim.waveMax}`;
        }
        if (this.waveFill) {
            const ratio = sim.waveMax > 0 ? Math.min(1, Math.max(0, sim.wave / sim.waveMax)) : 0;
            this.waveFill.fillRange = ratio;
        }
        this._invasion = sim.invasionActive;
        if (this.countdownLabel) {
            if (sim.victory) {
                this.countdownLabel.string = "守卫成功！";
                this.countdownLabel.color = COLOR_GOLD;
            } else if (sim.gameOver) {
                this.countdownLabel.string = "城堡陷落…";
                this.countdownLabel.color = COLOR_RED;
            } else if (sim.invasionActive) {
                this.countdownLabel.string = "怪物入侵中！";
                this.countdownLabel.color = COLOR_RED;
            } else {
                const second = Math.max(0, Math.ceil(sim.countdown));
                this.countdownLabel.string = `怪物入侵倒计时 ${second}s`;
                this.countdownLabel.color = COLOR_YELLOW;
            }
        }
    }

    /** 显示顶部提示 Toast */
    public showTip(text: string, duration: number = 1.8): void {
        if (!this.tipNode || !this.tipLabel) {
            return;
        }
        this.tipLabel.string = text;
        this.tipLabel.color = COLOR_DARK;
        this.tipNode.active = true;
        this._tipLeft = duration;
    }

    public get nickname(): string {
        return _G.userData && _G.userData.nickname ? _G.userData.nickname : "村长";
    }

    protected update(dt: number): void {
        this._elapsed += dt;
        if (this._tipLeft > 0) {
            this._tipLeft -= dt;
            if (this._tipLeft <= 0 && this.tipNode) {
                this.tipNode.active = false;
            }
        }
        if (this.battleButtonNode) {
            const scale = this._invasion ? 1 + 0.035 * Math.sin(this._elapsed * 6) : 1;
            this.battleButtonNode.setScale(scale, scale, 1);
        }
    }

    private handleBattleClick(): void {
        if (this.onBattleClick) {
            this.onBattleClick();
        }
    }
}
