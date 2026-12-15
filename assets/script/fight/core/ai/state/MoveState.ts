import type { FUnit } from "../../unit/FUnit";
import type { Vec2 } from "../../math/Vec2";
import { FStateId } from "../FStateId";
import { State } from "../StateMachine";
import type { FStateArgs } from "../FStateArgs";

/** 到达判定距离（像素） */
const ARRIVE_EPSILON = 4;
/** A* 重新寻路的间隔（秒） */
const REPATH_INTERVAL = 1.5;

/**
 * 移动状态。两种模式：
 * 1. 追击：target 为敌方单位，进入攻击距离后回待机（由 AI 决策攻击）；
 * 2. 走位：goal 为固定目标点（怪物沿路线推进 / 玩家点触移动），抵达后清除并回待机。
 *
 * 移动由 FUnit.applySteering 把「引导点」转成 RVO 期望速度，实际避让与位移由 RVOSimulator 完成；
 * 有网格地图时先经 A* 得到路径，取第一个路点作为引导点并周期性重算。
 */
export class MoveState extends State<FUnit, FStateId, FStateArgs[FStateId.MOVE]> {
    private _target: FUnit | null = null;
    private _goal: Vec2 | null = null;
    /** 当前引导点（A* 路径上的第一个路点；无地图时就是目标点） */
    private _steerPoint: Vec2 | null = null;
    private _repathTimer = 0;

    get id(): FStateId {
        return FStateId.MOVE;
    }

    onEnter(args: FStateArgs[FStateId.MOVE]): void {
        this._target = args.target ?? null;
        this._goal = args.goal ?? null;
        this._steerPoint = null;
        this._repathTimer = 0;
    }

    onUpdate(dt: number): void {
        const u = this.ctx;
        if (!u.isAlive) {
            this.leave();
            return;
        }

        // 模式 1：追击敌方单位
        if (this._target) {
            if (!this._target.isAlive) {
                this.leave();
                return;
            }
            if (u.canAttackTarget(this._target)) {
                this.leave();
                return;
            }
            this.steerTo(dt, this._target.pos);
            return;
        }

        // 模式 2：走向固定目标点
        if (this._goal) {
            // 推进途中进入警戒范围发现敌人：交回待机由 AI 重新决策（索敌 → 追击或攻击）。
            // 否则会「闷头走到终点」而忽略途中的英雄/炮塔/基地（终点被 RVO 挤开时还可能永远到不了）。
            if (u.findNearestEnemy(u.alertRange)) {
                this.leave();
                return;
            }
            const distSqr = u.pos.minus(this._goal).lengthSqr();
            if (distSqr <= ARRIVE_EPSILON * ARRIVE_EPSILON) {
                u.clearMoveGoal();
                this.leave();
                return;
            }
            this.steerTo(dt, this._goal);
            return;
        }

        this.leave();
    }

    /**
     * 计算本帧的引导点并交给单位。
     * 有地图：A* 取第一个路点；无地图：直接走向目标点。
     */
    private steerTo(dt: number, dest: Vec2): void {
        const u = this.ctx;
        const map = u.sim.map;
        if (!map) {
            u.setSteerTarget(dest);
            return;
        }

        this._repathTimer -= dt;
        const nearSteer = this._steerPoint
            ? u.pos.minus(this._steerPoint).lengthSqr() <= ARRIVE_EPSILON * ARRIVE_EPSILON
            : false;
        if (!this._steerPoint || nearSteer || this._repathTimer <= 0) {
            const path = map.findPath(u.pos, dest, true);
            this._steerPoint = path && path.length > 0 ? path[0] : dest;
            this._repathTimer = REPATH_INTERVAL;
        }
        u.setSteerTarget(this._steerPoint);
    }

    /** 结束移动，回到待机由 AI 重新决策 */
    private leave(): void {
        this.fsm.change(FStateId.IDLE);
    }

    onExit(): void {
        this._target = null;
        this._goal = null;
        this._steerPoint = null;
    }
}
