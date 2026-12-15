import { Vec2 } from "../math/Vec2";
import { FAI } from "../ai/FAI";
import { FStateId } from "../ai/FStateId";
import { Agent } from "../rvo/Agent";
import { RVOMath } from "../rvo/RVOMath";
import { SimEventType } from "../FSimulator";
import type { FSimulator } from "../FSimulator";

/** 阵营编号：0=玩家方，1=敌方（与旧工程 FGroupType 语义一致） */
export type UnitGroup = number;

/** 常用阵营编号 */
export const UnitGroupId = {
    /** 玩家方：英雄、炮塔、基地 */
    Player: 0,
    /** 敌方：怪物 */
    Enemy: 1,
};

/** 单位类型（决定默认行为与显示色块） */
export type UnitKind = "hero" | "tower" | "monster" | "base" | "pet";

/** 单位初始化参数 */
export interface UnitStats {
    kind: UnitKind;
    group: UnitGroup;
    /** 显示名 / 日志名，缺省用 kind */
    name?: string;
    hp: number;
    atk?: number;
    /** 攻击距离（像素，按中心距离判定，另加目标半径） */
    atkRange?: number;
    /** 警戒 / 索敌半径，缺省等于 atkRange */
    alertRange?: number;
    /** 攻击间隔（秒），决定两次攻击之间的最小间隔 */
    attackInterval?: number;
    /** 攻击前摇（秒），前摇结束结算伤害 */
    attackWindup?: number;
    /** 攻击后摇（秒），后摇结束回到待机 */
    attackRecovery?: number;
    moveSpeed?: number;
    radius?: number;
    /** 是否追击超出攻击距离的目标；塔/基地默认不追击 */
    canChase?: boolean;
    mass?: number;
    /** 死亡表现时长（秒） */
    deathDuration?: number;
}

/**
 * 战斗单位（纯逻辑层，零 Cocos 依赖）。
 *
 * 职责边界（对照旧工程 FObject 拆分出来的最小核心）：
 * - 数据与状态：位置、生命、攻击属性、目标、移动目标、RVO 代理；
 * - 委托 AI：所有状态迁移由 FAI + StateMachine 驱动；
 * - 委托模拟器：固定步长推进、事件广播。
 *
 * 显示层不持有本类引用以外的逻辑；显示层通过 FSimulator.onEvent / 每帧读取本类字段同步。
 */
export class FUnit {
    public readonly id: number;
    public readonly sim: FSimulator;

    public readonly kind: UnitKind;
    public readonly group: UnitGroup;
    public readonly unitName: string;

    /** 位置（逻辑坐标，原点在地图中心，y 向上） */
    public pos: Vec2;
    public radius: number;
    public mass: number;
    public moveSpeed: number;

    public hp: number;
    public maxHp: number;
    public atk: number;
    public atkRange: number;
    public alertRange: number;
    public attackInterval: number;
    public attackWindup: number;
    public attackRecovery: number;
    public canChase: boolean;
    public deathDuration: number;

    /** 攻击冷却剩余时间（秒） */
    public attackCooldown = 0;
    /** 面朝方向：1=右，-1=左（表现用） */
    public dir = 1;

    /** 逻辑存活（hp > 0）；死亡表现期间仍为 false，但 valid 可能为 true */
    public alive: boolean;
    /** 对象是否有效；DeadState 计时结束后置为 false，由模拟器回收 */
    public valid = true;

    /** 当前锁定的敌方目标 */
    public target: FUnit | null = null;
    /** 外部移动目标（怪物推进终点 / 玩家点触移动） */
    public moveGoal: Vec2 | null = null;

    /** 状态机 AI */
    public readonly ai: FAI;
    /** RVO 代理（仅可移动单位创建） */
    public agent: Agent | null = null;

    /** 当前帧期望前往的引导点（由 AI 状态设置，转成 RVO 期望速度） */
    private _steerGoal: Vec2 | null = null;

    constructor(sim: FSimulator, position: Vec2, stats: UnitStats) {
        this.sim = sim;
        this.id = sim.nextId();
        this.kind = stats.kind;
        this.group = stats.group;
        this.unitName = stats.name ?? stats.kind;
        this.pos = position.clone();

        this.radius = stats.radius ?? 16;
        this.mass = stats.mass ?? 1;
        this.moveSpeed = stats.moveSpeed ?? 0;

        this.hp = stats.hp;
        this.maxHp = stats.hp;
        this.atk = stats.atk ?? 0;
        this.atkRange = stats.atkRange ?? 0;
        this.alertRange = stats.alertRange ?? this.atkRange;
        this.attackInterval = stats.attackInterval ?? 1;
        this.attackWindup = stats.attackWindup ?? 0.2;
        this.attackRecovery = stats.attackRecovery ?? 0.1;
        this.canChase = stats.canChase ?? (stats.kind !== "tower" && stats.kind !== "base");
        this.deathDuration = stats.deathDuration ?? 0.3;
        this.alive = this.hp > 0;

        this.ai = new FAI(this);
        this.initAgent();
    }

    /** 可移动单位创建 RVO 代理（maxSpeed 取 moveSpeed×3，与旧工程一致，便于避让时走出侧向速度） */
    private initAgent(): void {
        if (this.moveSpeed <= 0) {
            return;
        }
        const agent = new Agent(this.id, this.radius, new Vec2(this.pos.x, this.pos.y), this.moveSpeed * 3, this.mass);
        agent.posUpdateCb = () => {
            this.pos.x = agent.position_.x;
            this.pos.y = agent.position_.y;
        };
        this.agent = agent;
        this.sim.rvo.addAgent(agent);
    }

    get isAlive(): boolean {
        return this.alive && this.valid;
    }

    /** 当前 AI 状态 id（调试/显示/测试用） */
    get stateId(): FStateId | null {
        return this.ai.stateId;
    }

    /** 每固定步长调用：冷却 → AI 状态机 → 转向期望速度 */
    public update(dt: number): void {
        if (!this.valid) {
            return;
        }
        if (this.attackCooldown > 0) {
            this.attackCooldown -= dt;
        }
        this.ai.update(dt);
        this.applySteering(dt);
    }

    /**
     * 把引导点转成 RVO 期望速度（或没有 RVO 代理时的直线移动）。
     * 这段等价于旧工程 FHeroObject / FEnemyObject.updatePos 中「goals → prefVelocity」的换算。
     */
    private applySteering(dt: number): void {
        if (!this.alive || !this._steerGoal) {
            this.stopVelocity();
            return;
        }

        if (this.agent) {
            const goal = this._steerGoal.minus(this.agent.position_);
            if (goal.lengthSqr() > 30) {
                const dir = RVOMath.normalize(goal);
                this.agent.prefVelocity_.x = dir.x * this.moveSpeed;
                this.agent.prefVelocity_.y = dir.y * this.moveSpeed;
            } else {
                this.agent.prefVelocity_.x = 0;
                this.agent.prefVelocity_.y = 0;
            }
            return;
        }

        // 无 RVO 代理：直线移动（moveSpeed=0 时不会再移动）
        if (this.moveSpeed <= 0) {
            return;
        }
        const diff = this._steerGoal.minus(this.pos);
        const len = Math.sqrt(diff.lengthSqr());
        if (len <= 0.0001) {
            return;
        }
        const step = Math.min(len, this.moveSpeed * dt);
        this.pos.x += (diff.x / len) * step;
        this.pos.y += (diff.y / len) * step;
    }

    /** 停止期望速度（不影响当前状态） */
    public stopVelocity(): void {
        if (this.agent) {
            this.agent.prefVelocity_.x = 0;
            this.agent.prefVelocity_.y = 0;
        }
    }

    /** 由 AI 状态设置本帧引导点 */
    public setSteerTarget(point: Vec2 | null): void {
        this._steerGoal = point;
    }

    /** 设置外部移动目标 */
    public setMoveGoal(goal: Vec2 | null): void {
        this.moveGoal = goal;
    }

    public clearMoveGoal(): void {
        this.moveGoal = null;
    }

    public faceTo(point: Vec2): void {
        this.dir = point.x >= this.pos.x ? 1 : -1;
    }

    public distSqrTo(other: Vec2): number {
        const dx = this.pos.x - other.x;
        const dy = this.pos.y - other.y;
        return dx * dx + dy * dy;
    }

    public distTo(other: FUnit): number {
        const dx = this.pos.x - other.pos.x;
        const dy = this.pos.y - other.pos.y;
        return Math.sqrt(dx * dx + dy * dy);
    }

    public isEnemy(other: FUnit): boolean {
        return other.group !== this.group;
    }

    /** 目标是否在攻击距离内（中心距离 ≤ 攻击距离 + 目标半径） */
    public canAttackTarget(target: FUnit | null): boolean {
        if (!target || !target.isAlive) {
            return false;
        }
        return this.distTo(target) <= this.atkRange + target.radius;
    }

    /** 攻击是否就绪（存活、有攻击力、冷却结束） */
    public canAttack(): boolean {
        return this.alive && this.atk > 0 && this.attackCooldown <= 0;
    }

    /**
     * 索敌：返回警戒半径内最近的敌对存活单位（距离相同取 id 较小者，保证确定性）。
     */
    public findNearestEnemy(range: number): FUnit | null {
        let best: FUnit | null = null;
        let bestDistSq = Number.POSITIVE_INFINITY;
        const maxSq = range * range;
        const objects = this.sim.objects;
        for (let i = 0; i < objects.length; i++) {
            const other = objects[i];
            if (other === this || !other.isAlive || !this.isEnemy(other)) {
                continue;
            }
            const dsq = this.distSqrTo(other.pos);
            if (dsq > maxSq) {
                continue;
            }
            if (!best || dsq < bestDistSq || (dsq === bestDistSq && other.id < best.id)) {
                best = other;
                bestDistSq = dsq;
            }
        }
        return best;
    }

    /**
     * 对目标结算一次攻击（由 AttackState 在前摇结束时调用）。
     * @returns 是否成功命中（冷却未就绪/超出范围返回 false）
     */
    public performAttack(target: FUnit): boolean {
        if (!this.canAttack()) {
            return false;
        }
        if (!this.canAttackTarget(target)) {
            return false;
        }
        this.faceTo(target.pos);
        this.attackCooldown = this.attackInterval;
        target.takeDamage(this.atk, this);
        this.sim.emit(SimEventType.ATTACK, this, { targetId: target.id, damage: this.atk });
        return true;
    }

    /** 承受伤害；生命归零进入死亡流程（状态机 DEAD → 计时后失效回收） */
    public takeDamage(amount: number, source: FUnit | null = null): void {
        if (!this.isAlive || amount <= 0) {
            return;
        }
        this.hp -= amount;
        this.sim.emit(SimEventType.DAMAGE, this, { amount, sourceId: source ? source.id : 0 });
        if (this.hp <= 0) {
            this.hp = 0;
            this.alive = false;
            this.target = null;
            this.setSteerTarget(null);
            this.stopVelocity();
            this.sim.emit(SimEventType.DEAD, this, { sourceId: source ? source.id : 0 });
            this.ai.onDead(this.deathDuration);
        }
    }

    /** 施加眩晕（受状态机打断规则约束） */
    public stun(duration: number): boolean {
        return this.ai.onStunned(duration);
    }

    /** 施加受击硬直 */
    public hit(duration: number): boolean {
        return this.ai.onHit(duration);
    }

    /** 销毁：移除 RVO 代理并标记失效（由 FSimulator 在回收阶段调用） */
    public destroy(): void {
        if (this.valid === false && this.agent === null) {
            return;
        }
        this.valid = false;
        this.alive = false;
        if (this.agent) {
            this.sim.rvo.removeAgent(this.id);
            this.agent = null;
        }
    }
}
