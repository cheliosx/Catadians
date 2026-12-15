import type { FUnit } from "../../unit/FUnit";
import { FStateId } from "../FStateId";
import { State } from "../StateMachine";

/**
 * 待机状态。
 * AI 在待机时由 FAI.update 触发决策（索敌 / 追击 / 攻击 / 走向目标点），
 * 本状态自身不做事；进入时停步并等待决策结果。
 */
export class IdleState extends State<FUnit, FStateId, void> {
    get id(): FStateId {
        return FStateId.IDLE;
    }

    onEnter(): void {
        // 进入待机即停步，下一步动作由 FAI.decide 决定
        this.ctx.setSteerTarget(null);
    }
}
