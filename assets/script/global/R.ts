import { instantiate, Node, Prefab, resources } from "cc";

/**
 * 功能模块 id 枚举（与 表格管理/数值表/G_功能模块[function].xlsx 保持一致）。
 * 新增界面时在此登记 id，业务代码用 RFunctionId.xxx 代替魔法数字。
 */
export enum RFunctionId {
    none = 0,
    home_view = 101,        // 主界面
    fight_view = 102,       // 战斗界面
    common_tips = 103,      // 通用弹窗
}

/**
 * 资源管理器（参考 card_client 的 _R，占位精简版）。
 * 负责按 resources 相对路径加载并实例化界面预制体，并缓存 Prefab 资源避免重复 IO。
 */
export class R {
    private readonly _prefabMap: Map<string, Prefab> = new Map();

    /**
     * 从 assets/resources 加载 Prefab 并实例化挂到父节点
     * @param path 相对 resources 的预制体路径（功能模块表 path 字段，不带扩展名）
     * @param parent 父节点
     */
    public async instantiatePrefab(path: string, parent: Node): Promise<Node | null> {
        const prefab = await this.loadPrefab(path);
        if (!prefab || !parent || !parent.isValid) {
            return null;
        }
        const node = instantiate(prefab);
        node.parent = parent;
        return node;
    }

    /** 加载并缓存 Prefab；失败返回 null（不抛异常） */
    public loadPrefab(path: string): Promise<Prefab | null> {
        const cached = this._prefabMap.get(path);
        if (cached && cached.isValid) {
            return Promise.resolve(cached);
        }
        return new Promise<Prefab | null>((resolve) => {
            resources.load(path, Prefab, (err: Error | null, prefab: Prefab | null) => {
                if (err || !prefab) {
                    console.error(`[R] 加载预制体失败: resources/${path}`, err);
                    resolve(null);
                    return;
                }
                prefab.addRef();
                this._prefabMap.set(path, prefab);
                resolve(prefab);
            });
        });
    }

    /** 释放缓存的全部 Prefab 引用 */
    public releaseAll(): void {
        for (const prefab of this._prefabMap.values()) {
            if (prefab && prefab.isValid) {
                prefab.decRef();
            }
        }
        this._prefabMap.clear();
    }
}

export const _R = new R();
