import { _decorator, Component, Node } from "cc";
import { FSimulator } from "../core/FSimulator";
import type { FUnit } from "../core/unit/FUnit";
import { BlockUnitRenderer } from "./BlockUnitRenderer";
import type { IUnitRenderer } from "./IUnitRenderer";

const { ccclass, property } = _decorator;

/**
 * 战斗表现舞台（显示层入口，挂在 Canvas 下任意节点即可）。
 *
 * 职责：
 * - 持有逻辑模拟器 FSimulator（不反向依赖任何显示对象）；
 * - 每帧驱动：sim.update(dt) → 同步逻辑单位到渲染器（创建 / 刷新 / 回收）；
 * - 当前渲染器为 BlockUnitRenderer（色块 + 文字占位）。
 *
 * 以后替换 Spine：
 * 1. 新增 SpineUnitRenderer implements IUnitRenderer；
 * 2. 将 createView 里的 BlockUnitRenderer 换掉（或抽出 rendererFactory 注入）；
 * 3. 逻辑层、FSimulator、FightStage 的同步流程都无需改动。
 */
@ccclass("FightStage")
export class FightStage extends Component {
    /** 单位显示挂载层；不设置则挂在当前节点 */
    @property(Node)
    public unitLayer: Node | null = null;

    private _sim: FSimulator | null = null;
    private readonly _views: Map<number, IUnitRenderer> = new Map();
    private _layer: Node | null = null;

    /** 当前绑定的模拟器（只读） */
    get simulator(): FSimulator | null {
        return this._sim;
    }

    /**
     * 绑定逻辑模拟器（由玩法层入口脚本调用）。
     * @param sim 已初始化好的 FSimulator
     */
    public bind(sim: FSimulator): void {
        this._sim = sim;
        this._layer = this.unitLayer ?? this.node;
    }

    protected update(dt: number): void {
        const sim = this._sim;
        if (!sim) {
            return;
        }
        // 1. 推进逻辑
        sim.update(dt);
        // 2. 同步显示
        this.syncViews(sim);
    }

    /** 逻辑 → 显示同步：创建缺失视图、刷新已有视图、销毁已回收单位的视图 */
    private syncViews(sim: FSimulator): void {
        const layer = this._layer ?? this.node;
        const liveIds = new Set<number>();

        for (let i = 0; i < sim.objects.length; i++) {
            const unit = sim.objects[i];
            liveIds.add(unit.id);

            let view = this._views.get(unit.id);
            if (!view) {
                view = this.createView(unit, layer);
                this._views.set(unit.id, view);
            } else {
                view.sync(unit);
            }
        }

        // 回收逻辑层已销毁单位的视图
        for (const [id, view] of this._views) {
            if (!liveIds.has(id)) {
                view.dispose();
                this._views.delete(id);
            }
        }
    }

    /** 创建占位渲染器（后续接 Spine 时替换为 SpineUnitRenderer） */
    private createView(unit: FUnit, layer: Node): IUnitRenderer {
        const node = new Node(`U_${unit.id}`);
        node.layer = layer.layer;
        node.parent = layer;
        const renderer = node.addComponent(BlockUnitRenderer);
        renderer.init(unit);
        return renderer;
    }
}
