import { FStateId } from "./FStateId";
import type { Vec2 } from "../math/Vec2";
import type { FUnit } from "../unit/FUnit";

/**
 * 状态机入参类型表（状态 ID → onEnter 参数）。
 *
 * 与 card_client 的 FStateArgs 同一思路：
 * - 状态类用 `FStateArgs[FStateId.XXX]` 声明自己的 onEnter 入参，取字段不需要断言；
 * - StateMachine.change / force 在调用端校验参数，漏传/写错字段会编译失败；
 * - 新增状态或改参数结构时，这张表缺项会直接编译报错。
 */
export interface FStateArgs {
    /** 待机：无入参 */
    [FStateId.IDLE]: void;
    /**
     * 移动：
     * - target：追击目标（进入攻击距离后回待机）
     * - goal：固定目标点（抵达后清除并回待机）
     */
    [FStateId.MOVE]: { target?: FUnit; goal?: Vec2 };
    /** 攻击：本次锁定的目标 */
    [FStateId.ATTACK]: { target: FUnit };
    /** 受击硬直：持续时长（秒） */
    [FStateId.HIT]: { duration: number };
    /** 眩晕：持续时长（秒） */
    [FStateId.STUN]: { duration: number };
    /** 死亡：死亡表现时长 + 结束回调 */
    [FStateId.DEAD]: { duration: number; callback?: () => void };
}
