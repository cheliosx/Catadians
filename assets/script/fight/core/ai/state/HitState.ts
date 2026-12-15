import type { FUnit } from "../../unit/FUnit";
import { FStateId } from "../FStateId";
import { State } from "../StateMachine";
import type { FStateArgs } from "../FStateArgs";

/**
 * 受击硬直状态。
 * 被打断当前动作、短暂僵直后回待机；再次受击会刷新时长（reentrant）。
 */
export class HitState extends State<FUnit, FStateId, FStateArgs[FStateId.HIT]> {
    private _left = 0;

    get id(): FStateId {
        return FStateId.HIT;
    }

    /** 连续受击时允许重新进入以刷新时长 */
    get reentrant(): boolean {
        return true;
    }

    onEnter(args: FStateArgs[FStateId.HIT]): void {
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
