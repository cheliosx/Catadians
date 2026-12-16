import { _decorator, Component, Node, sp, Sprite } from "cc";

const { ccclass, property } = _decorator;

/**
 * 怪物表现组件（挂载于 home_monster 预制体根节点）：
 * 使用 C1779 Spine 动画表现怪物（移动 run / 攻击 attack_melee_1），并同步血条与朝向。
 */
@ccclass("MonsterView")
export class MonsterView extends Component {
    @property(sp.Skeleton)
    public skeleton: sp.Skeleton = null;

    @property(Sprite)
    public hpFill: Sprite = null;

    @property(Node)
    public hpBar: Node = null;

    private _facing = 1;
    private _scale = 1;
    private _anim = "";
    private _hasSpine = false;

    public init(data: sp.SkeletonData | null, maxHp: number, scale: number = 1): void {
        this._scale = scale > 0 ? scale : 1;
        this._facing = 1;
        this._anim = "";
        this._hasSpine = false;
        if (this.skeleton && data) {
            this.skeleton.skeletonData = data;
            this.skeleton.loop = true;
            this.skeleton.node.setScale(this._scale, this._scale, 1);
            this._hasSpine = true;
            this.skeleton.setSkin("default");
            this.playAnim("run");
        } else if (this.skeleton) {
            this.skeleton.node.setScale(this._scale, this._scale, 1);
        }
        if (this.hpBar) {
            const baseY = 44 + 46 * this._scale;
            this.hpBar.setPosition(0, Math.round(baseY), 0);
        }
        this.setHp(maxHp, maxHp);
    }

    /** 根据怪物状态切换动画：移动 run / 攻击 attack_melee_1 */
    public setState(moving: boolean): void {
        this.playAnim(moving ? "run" : "attack_melee_1");
    }

    private playAnim(name: string): void {
        if (!this._hasSpine || !this.skeleton || this._anim === name) {
            return;
        }
        this._anim = name;
        this.skeleton.setAnimation(0, name, true);
    }

    public setHp(hp: number, maxHp: number): void {
        if (!this.hpFill) {
            return;
        }
        const ratio = maxHp > 0 ? Math.min(1, Math.max(0, hp / maxHp)) : 0;
        this.hpFill.fillRange = ratio;
    }

    public get facing(): number {
        return this._facing;
    }

    public setFacing(dir: number): void {
        const value = dir < 0 ? -1 : 1;
        if (value === this._facing) {
            return;
        }
        this._facing = value;
        if (this.skeleton) {
            this.skeleton.node.setScale(value * this._scale, this._scale, 1);
        }
    }
}
