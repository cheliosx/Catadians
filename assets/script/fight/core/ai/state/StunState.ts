import type { FUnit } from "../../unit/FUnit";
import { FStateId } from "../FStateId";
import { State } from "../StateMachine";
import type { FStateArgs } from "../FStateArgs";

/**
 * 眩晕状态（控制类）。
 * - 进入时停步，期间不能行动；
 * - 不可被其它 force 类效果打断（例如连续眩晕、受击），只能自然结束或由死亡（普通 change）接管。
 */
export class StunState extends State<FUnit, FStateId, FStateArgs[FStateId.STUN]> {
    private _left = 0;

    get id(): FStateId {
        return FStateId.STUN;
    }

    /** 控制状态不允许被 force 打断 */
    get interruptible(): boolean {
        return false;
    }

    /** 眩晕中拒绝一切 force 切换（防止被再次眩晕/受击打断） */
    canTransitionTo(nextId: FStateId): boolean {
        return false;
    }

    onEnter(args: FStateArgs[FStateId.STUN]): void {
        this._left = args.duration;
        this.ctx.setSteerTarget(null);
    }

    onUpdate(dt: number): void {
        this._left -= dt;
        if (this._left <= 0) {
            this.fsm.change(FStateId.IDLE);
        }
    }
}
