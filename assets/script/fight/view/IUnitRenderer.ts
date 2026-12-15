import type { FUnit } from "../core/unit/FUnit";

/**
 * 单位渲染器接口（显示层契约）。
 *
 * 逻辑层不关心实现：现在的占位实现是 BlockUnitRenderer（Graphics 色块 + Label 文字）；
 * 后续补 Spine 动画时，新增 SpineUnitRenderer 实现本接口即可，FightStage 不用改。
 */
export interface IUnitRenderer {
    /** 绑定逻辑单位（由 FightStage 创建节点后调用） */
    init(unit: FUnit): void;
    /** 每帧同步（位置、血量、状态） */
    sync(unit: FUnit): void;
    /** 销毁显示节点 */
    dispose(): void;
}
