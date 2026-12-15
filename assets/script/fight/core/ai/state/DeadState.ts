import type { FUnit } from "../../unit/FUnit";
import { FStateId } from "../FStateId";
import { State } from "../StateMachine";
import type { FStateArgs } from "../FStateArgs";

/**
 * 死亡状态。
 * - 不可被任何状态打断（interruptible=false）；
 * - 倒计时结束后把单位标记为失效，由 FSimulator 在当帧回收。
 */
export class DeadState extends State<FUnit, FStateId, FStateArgs[FStateId.DEAD]> {
    private _left = 0;
    private _callback: (() => void) | null = null;
    private _finished = false;

    get id(): FStateId {
        return FStateId.DEAD;
    }

    get interruptible(): boolean {
        return false;
    }

    canTransitionTo(nextId: FStateId): boolean {
        return false;
    }

    onEnter(args: FStateArgs[FStateId.DEAD]): void {
        this._left = args.duration;
        this._callback = args.callback ?? null;
        this._finished = false;
        this.ctx.setSteerTarget(null);
    }

    onUpdate(dt: number): void {
        this._left -= dt;
        if (this._left <= 0) {
            this.finish();
        }
    }

    private finish(): void {
        if (this._finished) {
            return;
        }
        this._finished = true;
        this.ctx.valid = false;
        if (this._callback) {
            this._callback();
        }
    }
}
