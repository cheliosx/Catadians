import { _decorator, Component, Node, tween, v3 } from "cc";
import { _G } from "../global/G";
import { _R } from "../global/R";
import { LongLoadView } from "./LongLoadView";
import { ShortLoadView } from "./ShortLoadView";
import { ViewObject } from "./ViewObject";

const { ccclass, property } = _decorator;

/**
 * 窗口管理器（参考 card_client 的 ViewManage）。
 *
 * 职责：
 * - 按功能模块表 G_功能模块[function] 的 id 加载并显示界面（layer0 常规界面 / layer1 顶层浮窗）；
 * - 记录单例界面（功能模块表 instance=1）并在再次打开时复用、置顶；
 * - 动态加载期间切换 ShortLoadView 短暂加载遮罩；
 * - 提供按名称/路径查找、关闭上层/下层界面、清理单例缓存等接口。
 *
 * 界面预制体放在 assets/resources 下，功能模块表 path 字段填相对 resources 的路径（不带扩展名）。
 */
@ccclass("ViewManage")
export class ViewManage extends Component {
    @property(Node)
    public layer0: Node = null;

    @property(Node)
    public layer1: Node = null;

    @property(ShortLoadView)
    public shortLoadView: ShortLoadView = null;

    @property(LongLoadView)
    public loadLongView: LongLoadView = null;

    @property(Node)
    public layerSys: Node = null;

    private pathToViewObject: Map<string, ViewObject> = new Map();

    protected onLoad(): void {
        if (this.shortLoadView && this.shortLoadView.node && this.shortLoadView.node.isValid) {
            this.shortLoadView.node.active = false;
        }
        if (this.loadLongView && this.loadLongView.node && this.loadLongView.node.isValid) {
            this.loadLongView.node.active = true;
        }
    }

    /** 显示短暂加载界面 */
    public startShortLoad(): void {
        if (this.shortLoadView) {
            this.shortLoadView.show();
        }
    }

    /** 关闭短暂加载界面 */
    public endShortLoad(): void {
        if (this.shortLoadView) {
            this.shortLoadView.close();
        }
    }

    /** 打开进度条加载界面 */
    public startLongLoad(): void {
        if (this.loadLongView && this.loadLongView.node && this.loadLongView.node.isValid) {
            this.loadLongView.node.active = true;
            this.loadLongView.init();
        }
    }

    /** 获取最上层的界面 */
    public getTopView(): ViewObject | null {
        if (!this.layer0 || !this.layer0.isValid) {
            return null;
        }
        const nodes = this.layer0.children;
        for (let i = nodes.length - 1; i >= 0; i--) {
            const viewObject = nodes[i].getComponent(ViewObject);
            if (viewObject && viewObject.node.active) {
                return viewObject;
            }
        }
        return null;
    }

    /** 按界面名称查找（ViewObject.getViewName 返回值） */
    public getViewByName(name: string): ViewObject | null {
        if (!this.layer0 || !this.layer0.isValid) {
            return null;
        }
        const nodes = this.layer0.children;
        for (let i = nodes.length - 1; i >= 0; i--) {
            const viewObject = nodes[i].getComponent(ViewObject);
            if (viewObject && viewObject.getViewName() === name) {
                return viewObject;
            }
        }
        return null;
    }

    /** 按资源路径查找已挂载的界面 */
    public getViewByPath(path: string): ViewObject | null {
        if (!this.layer0 || !this.layer0.isValid) {
            return null;
        }
        const nodes = this.layer0.children;
        const paths = path.split("/");
        const nodeName = paths[paths.length - 1];
        for (let i = nodes.length - 1; i >= 0; i--) {
            const viewObject = nodes[i].getComponent(ViewObject);
            if (viewObject && viewObject.node.name === nodeName) {
                return viewObject;
            }
        }
        return null;
    }

    /** 关闭所有位于当前界面上层的界面 */
    public closeAllViewOnCurrView(view: ViewObject): void {
        if (!this.layer0 || !this.layer0.isValid || !view || !view.node || !view.node.isValid) {
            return;
        }
        const nodes = this.layer0.children;
        const index = nodes.findIndex((n) => n.name === view.node.name);
        for (let i = nodes.length - 1; i > index; i--) {
            const viewObject = nodes[i].getComponent(ViewObject);
            if (viewObject) {
                viewObject.close();
            }
        }
    }

    /** 关闭所有位于当前界面下层的界面 */
    public closeAllViewBottomCurrView(view: ViewObject): void {
        if (!this.layer0 || !this.layer0.isValid || !view || !view.node || !view.node.isValid) {
            return;
        }
        const nodes = this.layer0.children;
        const targetIndex = nodes.findIndex((n) => n.name === view.node.name);
        if (targetIndex < 0) {
            return;
        }
        for (let i = 0; i < targetIndex; i++) {
            const viewObject = nodes[i].getComponent(ViewObject);
            if (viewObject) {
                viewObject.close();
            }
        }
    }

    public getViewCount(): number {
        return this.layer0 && this.layer0.isValid ? this.layer0.children.length : 0;
    }

    /** 显示功能界面（挂载至 layer0） */
    public async showViewObject(id: number, load: boolean = true): Promise<ViewObject | null> {
        return this.showViewObjectOnLayer(id, this.layer0, load);
    }

    /** 显示顶层浮窗界面（挂载至 layer1，可压过常规界面与顶层弹窗） */
    public async showTopViewObject(id: number, load: boolean = true): Promise<ViewObject | null> {
        return this.showViewObjectOnLayer(id, this.layer1, load);
    }

    /** 获取当前已挂载在 layer1 上的指定功能单例窗口节点（未打开时返回 null） */
    public getMountedTopViewNode(id: number): Node | null {
        const fn = this.getFunctionConfig(id);
        if (!fn) {
            return null;
        }
        const viewObject = this.pathToViewObject.get(fn.path);
        if (!viewObject || !viewObject.isValid || !viewObject.node || !viewObject.node.isValid) {
            return null;
        }
        if (viewObject.node.parent !== this.layer1) {
            return null;
        }
        return viewObject.node;
    }

    private getFunctionConfig(id: number): Readonly<any> | null {
        const excel = _G.excel as any;
        const fn = excel && excel.function && excel.function.functionEntityMap
            ? excel.function.functionEntityMap.findById(id)
            : null;
        return fn || null;
    }

    private async showViewObjectOnLayer(id: number, targetLayer: Node, load: boolean = true): Promise<ViewObject | null> {
        if (!targetLayer || !targetLayer.isValid) {
            console.warn(`[ViewManage] 目标层无效，无法打开界面 id=${id}`);
            return null;
        }
        const fn = this.getFunctionConfig(id);
        if (!fn) {
            console.warn(`[ViewManage] 功能模块表未配置 id=${id}`);
            return null;
        }

        let viewObject = this.pathToViewObject.get(fn.path);
        if (viewObject && (!viewObject.isValid || !viewObject.node || !viewObject.node.isValid)) {
            // 单例缓存节点已被外部销毁，清理失效引用
            this.pathToViewObject.delete(fn.path);
            viewObject = null;
        }

        if (viewObject) {
            if (viewObject.node.parent !== targetLayer) {
                viewObject.node.parent = targetLayer;
            }
            viewObject.node.setSiblingIndex(999);
        } else {
            if (load) {
                this.startShortLoad();
            }
            let node: Node | null = null;
            try {
                node = await _R.instantiatePrefab(fn.path, targetLayer);
            } catch (e) {
                console.error(`[ViewManage] 加载界面异常: ${fn.path}`, e);
            } finally {
                if (load) {
                    this.endShortLoad();
                }
            }
            if (!node) {
                console.warn(`[ViewManage] 界面预制体加载失败: ${fn.path}`);
                return null;
            }
            viewObject = node.getComponent(ViewObject);
            if (!viewObject) {
                console.warn(`[ViewManage] 预制体根节点缺少 ViewObject 组件: ${fn.path}`);
                node.destroy();
                return null;
            }
            viewObject.viewManage = this;
            if (fn.instance === 1) {
                viewObject.instance = true;
                this.pathToViewObject.set(fn.path, viewObject);
            }
        }

        // 通用弹窗动态效果：对界面第二个子节点做弹跳缩放
        if (fn.Spine === 1 && viewObject.node.children.length > 1) {
            const target = viewObject.node.children[1];
            tween(target)
                .to(0.1, { scale: v3(1.05, 1.05, 1) })
                .to(0.1, { scale: v3(0.95, 0.95, 1) })
                .to(0.1, { scale: v3(1, 1, 1) })
                .start();
        }

        return viewObject;
    }

    /** 关闭除了主界面（最底层 interface）以外的所有界面 */
    public closeAllView(): void {
        if (!this.layer0 || !this.layer0.isValid) {
            return;
        }
        const nodes = this.layer0.children;
        for (let i = nodes.length - 1; i >= 1; i--) {
            const viewObject = nodes[i].getComponent(ViewObject);
            if (viewObject) {
                viewObject.close();
            }
        }
    }

    /** 清理全部单例视图缓存 */
    public clearAllViewObjects(): void {
        for (const [key, value] of this.pathToViewObject) {
            if (!value || !value.isValid || !value.node || !value.node.isValid) {
                this.pathToViewObject.delete(key);
                continue;
            }
            value.node.destroy();
            this.pathToViewObject.delete(key);
        }
    }
}
