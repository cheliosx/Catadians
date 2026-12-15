import type { Vec2 } from "../math/Vec2";
import type { FUnit } from "../unit/FUnit";
import { FStateId } from "./FStateId";
import { StateMachine } from "./StateMachine";
import type { FStateArgs } from "./FStateArgs";
import { IdleState } from "./state/IdleState";
import { MoveState } from "./state/MoveState";
import { AttackState } from "./state/AttackState";
import { HitState } from "./state/HitState";
import { StunState } from "./state/StunState";
import { DeadState } from "./state/DeadState";

/** 到达判定距离（像素），与 MoveState 中的 ARRIVE_EPSILON 保持一致 */
const ARRIVE_EPSILON = 4;

/** AI 决策结果：只会产出移动 / 攻击两种决策 */
type AIDecision =
    | { id: FStateId.ATTACK; target: FUnit }
    | { id: FStateId.MOVE; target?: FUnit; goal?: Vec2 };

/**
 * 战斗 AI 系统（塔防适配版）。
 *
 * 对照旧工程 FEAI / FHeroAI / FPetAI 的隐式分支：
 * - 旧：`dTime` 硬直 + `_aiTime` 计时 + 多层 if/else 推断状态，任何状态迁移都要靠人读代码脑补；
 * - 新：全部状态收进 StateMachine，状态集合见 FStateId，迁移见各 State 实现，
 *   FAI 只保留「待机时决策 + 对外事件入口」，与 card_client 的 FAI 模式一致。
 *
 * 对外事件入口：onStunned / onHit / onDead；
 * 行为差异（炮塔/基地/怪物/英雄）由单位属性（canChase、alertRange、moveGoal 等）控制，
 * 不再为每种单位写一个 if/else 堆叠的 AI 子类。
 */
export class FAI {
    public readonly character: FUnit;
    private readonly fsm: StateMachine<FUnit, FStateId, FStateArgs>;

    constructor(character: FUnit) {
        this.character = character;
        this.fsm = new StateMachine<FUnit, FStateId, FStateArgs>();
        this.fsm.register(new IdleState(this.fsm, character));
        this.fsm.register(new MoveState(this.fsm, character));
        this.fsm.register(new AttackState(this.fsm, character));
        this.fsm.register(new HitState(this.fsm, character));
        this.fsm.register(new StunState(this.fsm, character));
        this.fsm.register(new DeadState(this.fsm, character));
        this.fsm.change(FStateId.IDLE);
    }

    /** 当前状态 ID（调试 / 显示 / 测试用） */
    get stateId(): FStateId | null {
        return this.fsm.id;
    }

    /** 强制回到待机（换波清场等场景）；已死亡不处理 */
    public interrupt(): boolean {
        const c = this.character;
        if (!c || !c.isAlive) {
            return false;
        }
        return this.fsm.change(FStateId.IDLE);
    }

    /**
     * 施加受击硬直。
     * 受击走 force：当前状态不可打断（眩晕/死亡）时返回 false。
     */
    public onHit(duration: number): boolean {
        return this.fsm.force(FStateId.HIT, { duration });
    }

    /**
     * 施加眩晕。
     * 眩晕走 force：当前处于不可打断状态（眩晕中/死亡）时返回 false。
     */
    public onStunned(duration: number): boolean {
        return this.fsm.force(FStateId.STUN, { duration });
    }

    /**
     * 死亡。
     * 使用普通 change（不受打断规则约束）：任何状态都能进入死亡。
     */
    public onDead(duration: number, callback?: () => void): boolean {
        return this.fsm.change(FStateId.DEAD, { duration, callback });
    }

    /** 是否正在攻击 */
    public isAttacking(): boolean {
        return this.fsm.id === FStateId.ATTACK;
    }

    /**
     * 推进 AI：处于待机时先做一次决策，再推进当前状态。
     */
    public update(dt: number): void {
        if (this.fsm.id === FStateId.IDLE) {
            const decision = this.decide();
            if (decision) {
                if (decision.id === FStateId.MOVE) {
                    this.fsm.change(FStateId.MOVE, { target: decision.target, goal: decision.goal });
                } else {
                    this.fsm.change(FStateId.ATTACK, { target: decision.target });
                }
            }
        }
        this.fsm.update(dt);
    }

    /**
     * 决策：只在待机状态调用。
     *
     * 决策顺序：
     * 1. 目标保持：当前目标仍存活、是敌人且未离开警戒范围则沿用；
     * 2. 索敌：在警戒范围内找最近的敌人；
     * 3. 有目标：攻击距离内且攻击就绪 → 攻击；否则可追击则移动追击；否则原地等待；
     * 4. 无目标：存在移动目标（怪物推进终点 / 玩家点触移动）且未到达 → 前往该点。
     */
    private decide(): AIDecision | null {
        const u = this.character;
        if (!u.isAlive) {
            return null;
        }

        // 1. 目标保持
        let target = u.target;
        if (target && (!target.isAlive || !u.isEnemy(target) || u.distTo(target) > u.alertRange)) {
            target = null;
        }
        // 2. 索敌
        if (!target) {
            target = u.findNearestEnemy(u.alertRange);
        }
        u.target = target;

        if (target) {
            // 3. 有目标
            if (u.canAttackTarget(target)) {
                if (u.canAttack()) {
                    return { id: FStateId.ATTACK, target };
                }
                return null; // 冷却中：原地等待
            }
            if (u.canChase) {
                return { id: FStateId.MOVE, target };
            }
            return null; // 炮塔/基地不追击
        }

        // 4. 无目标：执行移动目标
        const goal = u.moveGoal;
        if (goal && u.distSqrTo(goal) > ARRIVE_EPSILON * ARRIVE_EPSILON) {
            return { id: FStateId.MOVE, goal };
        }
        return null;
    }
}
