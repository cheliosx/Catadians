import type { FUnit } from "../../unit/FUnit";
import { FStateId } from "../FStateId";
import { State } from "../StateMachine";
import type { FStateArgs } from "../FStateArgs";

/**
 * 攻击状态。
 *
 * 时间轴：onEnter → 经过 attackWindup（前摇）结算一次伤害 → 经过 attackRecovery（后摇）回待机。
 * 攻击冷却（attackInterval）由 FUnit.canAttack 控制：
 * 后摇结束时若冷却未结束，待机期间不会再次进入攻击。
 *
 * 远程弹道/命中特效等表现由显示层监听 SimEventType.ATTACK 实现，逻辑层只做数值结算。
 */
export class AttackState extends State<FUnit, FStateId, FStateArgs[FStateId.ATTACK]> {
    private _target: FUnit | null = null;
    private _elapsed = 0;
    private _fired = false;

    get id(): FStateId {
        return FStateId.ATTACK;
    }

    onEnter(args: FStateArgs[FStateId.ATTACK]): void {
        this._target = args.target;
        this._elapsed = 0;
        this._fired = false;
        // 攻击时站定并朝向目标
        this.ctx.setSteerTarget(null);
        this.ctx.faceTo(args.target.pos);
    }

    onUpdate(dt: number): void {
        const u = this.ctx;
        this._elapsed += dt;

        // 前摇结束：结算一次伤害
        if (!this._fired && this._elapsed >= u.attackWindup) {
            this._fired = true;
            const target = this._target;
            if (target && target.isAlive) {
                u.performAttack(target);
            }
        }

        // 前摇 + 后摇结束：回待机
        if (this._elapsed >= u.attackWindup + u.attackRecovery) {
            this.fsm.change(FStateId.IDLE);
        }
    }

    onExit(): void {
        this._target = null;
    }
}
