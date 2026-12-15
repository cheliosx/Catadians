/**
 * 通用状态机底座（纯逻辑层，零依赖）。
 *
 * 设计参考 card_client/fight/core/AI/fsm/StateMachine.ts：
 * - State 抽象类定义 onEnter / onUpdate / onExit 生命周期与打断规则；
 * - StateMachine 负责注册与切换：change 为普通切换，force 为受打断规则约束的强制切换；
 * - 泛型 TArgsMap 把「状态 ID → onEnter 入参类型」集中声明，change / force 调用端可得到类型校验。
 */

/**
 * 状态基类。
 * @typeParam T 状态驱动的上下文对象类型
 * @typeParam TId 状态 ID 类型
 * @typeParam TArgs onEnter 的入参类型
 */
export abstract class State<T, TId extends string, TArgs> {
    /** 所属状态机，用于发起状态切换 */
    protected readonly fsm: StateMachine<T, TId, any>;
    /** 状态关联的上下文对象 */
    protected readonly ctx: T;

    constructor(fsm: StateMachine<T, TId, any>, ctx: T) {
        this.fsm = fsm;
        this.ctx = ctx;
    }

    /** 状态在状态机中的唯一 ID */
    abstract get id(): TId;

    /** 是否允许被 force 类切换打断（默认允许） */
    get interruptible(): boolean {
        return true;
    }

    /**
     * 目标状态能否打断当前状态（force 前的准入判断）。
     * 默认只看 interruptible；控制类状态可覆写为「不允许任何强制切换」。
     */
    public canTransitionTo(nextId: TId): boolean {
        return this.interruptible;
    }

    /** 同 ID 状态是否允许重新进入（默认不允许） */
    get reentrant(): boolean {
        return false;
    }

    /** 进入状态 */
    onEnter(args?: TArgs): void { }

    /** 更新状态逻辑 */
    onUpdate(dt: number): void { }

    /** 离开状态；interrupted=true 表示被 force 强制切换 */
    onExit(interrupted: boolean = false): void { }
}

/**
 * 状态机：管理状态注册、当前状态与状态切换。
 * @typeParam T 上下文对象类型
 * @typeParam TId 状态 ID 类型
 * @typeParam TArgsMap 状态 ID → onEnter 入参类型映射
 */
export class StateMachine<
    T,
    TId extends string,
    TArgsMap extends Record<TId, unknown> = Record<TId, unknown>,
> {
    /** 已注册状态。异构容器，具体类型由 TArgsMap 在调用端恢复 */
    private readonly states = new Map<TId, State<T, TId, any>>();
    /** 当前状态，尚未初始化时为 null */
    private currentState: State<T, TId, any> | null = null;

    get current(): State<T, TId, any> | null {
        return this.currentState;
    }

    get id(): TId | null {
        return this.currentState ? this.currentState.id : null;
    }

    /**
     * 注册状态；重复 ID 抛异常（尽早暴露配置错误）。
     */
    register(state: State<T, TId, any>): void {
        if (this.states.has(state.id)) {
            throw new Error(`状态已注册: ${state.id}`);
        }
        this.states.set(state.id, state);
    }

    /**
     * 普通切换；目标与当前状态相同则忽略（声明 reentrant 的状态会重新进入）。
     * @returns 切换成功返回 true；同状态（且不可重入）或目标未注册返回 false
     */
    change<K extends TId>(id: K, args?: TArgsMap[K]): boolean {
        return this.transition(id, args, false);
    }

    /**
     * 强制切换；当前状态拒绝被目标状态打断时返回 false。
     */
    force<K extends TId>(id: K, args?: TArgsMap[K]): boolean {
        if (this.currentState && !this.currentState.canTransitionTo(id)) {
            return false;
        }
        return this.transition(id, args, true);
    }

    /** 推进当前状态 */
    update(dt: number): void {
        if (this.currentState) {
            this.currentState.onUpdate(dt);
        }
    }

    private transition(id: TId, args: unknown, interrupted: boolean): boolean {
        const nextState = this.states.get(id);
        if (!nextState) {
            return false;
        }
        // 同 ID 默认忽略，声明 reentrant 的状态允许重新进入
        if (this.currentState === nextState && !nextState.reentrant) {
            return false;
        }
        if (this.currentState) {
            this.currentState.onExit(interrupted);
        }
        this.currentState = nextState;
        nextState.onEnter(args);
        return true;
    }
}
