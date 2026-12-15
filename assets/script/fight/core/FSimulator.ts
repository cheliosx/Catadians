import { GridMap } from "./map/GridMap";
import { RVOSimulator } from "./rvo/RVOSimulator";
import type { FUnit } from "./unit/FUnit";

/** 逻辑层向显示层广播的事件类型 */
export enum SimEventType {
    /** 单位加入战场 */
    ADD = "add",
    /** 单位被回收 */
    REMOVE = "remove",
    /** 受到伤害 */
    DAMAGE = "damage",
    /** 死亡（进入死亡表现） */
    DEAD = "dead",
    /** 发起一次攻击命中 */
    ATTACK = "attack",
}

export interface SimEvent {
    type: SimEventType;
    unit: FUnit;
    data?: any;
}

export type SimEventCallback = (event: SimEvent) => void;

export interface FSimulatorOptions {
    /** 固定步长（秒）；默认 0.04（25 帧/秒逻辑帧，沿用旧工程） */
    dt?: number;
    map?: GridMap | null;
}

/**
 * 战斗模拟器（纯逻辑层）。
 *
 * 由旧工程 FSimulator 裁剪而来，只保留「固定步长推进 + 对象增删 + 事件广播」：
 * - 固定步长：update(dt) 用累积器驱动 fixedUpdate()，与渲染帧率解耦、结果可复现；
 * - 每步顺序：合入新增 → 单位逻辑（AI/冷却/期望速度）→ RVO 推进 → 回收失效单位；
 * - 事件只做数据通知（onEvent 回调），不直接操作任何显示节点 → 逻辑与显示分离。
 *
 * 被裁剪掉的旧职责（PVP 匹配、GM 指令、录像序列化、关卡波次等）由玩法层按需外挂。
 */
export class FSimulator {
    /** 固定步长（秒） */
    public readonly dt: number;
    /** 当前逻辑帧号（从 1 开始） */
    public frameIndex = 0;
    /** RVO2 模拟器 */
    public readonly rvo = new RVOSimulator();
    /** 网格地图（可空：无地图时单位走直线移动） */
    public map: GridMap | null;
    /** 存活单位列表（含死亡表现中的单位，直至无效后回收） */
    public objects: FUnit[] = [];
    /** 事件监听（显示层 / 测试脚本挂载） */
    public onEvent: SimEventCallback | null = null;

    private readonly _pending: FUnit[] = [];
    private _accumulator = 0;
    private _nextId = 1;

    constructor(options: FSimulatorOptions = {}) {
        this.dt = options.dt ?? 0.04;
        this.map = options.map ?? null;
    }

    /** 分配单位唯一 id */
    public nextId(): number {
        return this._nextId++;
    }

    /** 加入单位（下一固定步生效） */
    public addUnit(unit: FUnit): void {
        this._pending.push(unit);
    }

    /** 广播事件 */
    public emit(type: SimEventType, unit: FUnit, data?: any): void {
        if (this.onEvent) {
            this.onEvent({ type, unit, data });
        }
    }

    /**
     * 按真实经过时间推进（内部按累积器拆成若干固定步长）。
     */
    public update(dt: number): void {
        this._accumulator += dt;
        // 1e-9 容差：避免 1/60 累加 60 次得到 0.9999999 而少走 1 帧（浮点误差）
        while (this._accumulator + 1e-9 >= this.dt) {
            this._accumulator -= this.dt;
            this.fixedUpdate();
        }
    }

    /** 直接推进 n 个固定步长（测试脚本用） */
    public step(count: number = 1): void {
        for (let i = 0; i < count; i++) {
            this.fixedUpdate();
        }
    }

    /** 推进一个固定步长 */
    public fixedUpdate(): void {
        this.frameIndex++;

        // 1. 合入新增
        if (this._pending.length > 0) {
            for (let i = 0; i < this._pending.length; i++) {
                const unit = this._pending[i];
                this.objects.push(unit);
                this.emit(SimEventType.ADD, unit);
            }
            this._pending.length = 0;
        }

        // 2. 单位逻辑：AI 状态机、冷却、期望速度
        for (let i = 0; i < this.objects.length; i++) {
            this.objects[i].update(this.dt);
        }

        // 3. RVO 推进；Agent 位置经 posUpdateCb 写回 FUnit.pos
        this.rvo.run(this.dt);

        // 4. 回收失效单位
        for (let i = this.objects.length - 1; i >= 0; i--) {
            const unit = this.objects[i];
            if (!unit.valid) {
                unit.destroy();
                this.objects.splice(i, 1);
                this.emit(SimEventType.REMOVE, unit);
            }
        }
    }
}
