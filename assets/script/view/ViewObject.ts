import { _decorator, Component, Node } from "cc";
import type { ViewManage } from "./ViewManage";

const { ccclass, disallowMultiple } = _decorator;

/**
 * 窗口事件
 */
export enum ViewEvent {
    open,   // 界面被打开
    close,  // 界面被关闭
    pop,    // 界面上弹出
}

/**
 * 视图对象基类（参考 card_client 的 ViewObject）。
 *
 * 由 ViewManage 挂载到 layer0 / layer1 下的界面节点上：
 * - instance=true：单例缓存，close() 只从父节点移除、不销毁，下次打开复用；
 * - instance=false：非单例，close() 销毁节点；
 * - show(prev) 可隐藏上一界面，close() 时恢复显示；
 * - 子类通过继承并重写 getViewName() 提供功能名（ViewManage.getViewByName 使用）。
 */
@ccclass("ViewObject")
@disallowMultiple(true)
export class ViewObject extends Component {
    /** 是否单例模式（对应功能模块表 instance 字段） */
    public instance: boolean = false;

    /** 视图管理器（由 ViewManage 在打开时注入） */
    public viewManage: ViewManage | null = null;

    /** 当前界面从哪个界面创建过来，用于返回上个界面 */
    private prev: ViewObject | null = null;

    /** 窗口事件回调 */
    public eventCallback: ((event: ViewEvent) => void) | null = null;

    /** 设置窗口事件监听 */
    public setEventCallback(eventCallback: (event: ViewEvent) => void): void {
        this.eventCallback = eventCallback;
    }

    /**
     * 显示界面
     * @param prev 父界面（传入后显示本界面时隐藏父界面，关闭时恢复）
     */
    public show(prev?: ViewObject): void {
        this.prev = prev || null;
        if (this.prev && this.prev.node && this.prev.node.isValid) {
            this.prev.node.active = false;
        }
        this.node.active = true;
        this.sendEvent(ViewEvent.open);
    }

    /**
     * 关闭界面：恢复父界面；单例只移出父节点，非单例销毁节点
     */
    public close(): void {
        if (!this.node || !this.node.isValid) {
            return;
        }
        if (this.prev && this.prev.node && this.prev.node.isValid) {
            this.prev.node.active = true;
        }
        if (this.instance) {
            this.node.removeFromParent();
        } else {
            this.node.destroy();
        }
        this.sendEvent(ViewEvent.close);
    }

    /**
     * 销毁所有父界面后销毁自身
     */
    public __destroyAll(): void {
        if (this.prev && this.prev.node && this.prev.node.isValid) {
            this.prev.__destroyAll();
        }
        if (this.node && this.node.isValid) {
            this.node.destroy();
        }
        this.sendEvent(ViewEvent.close);
    }

    /** 分发窗口事件 */
    private sendEvent(event: ViewEvent): void {
        if (this.eventCallback) {
            this.eventCallback(event);
        }
    }

    /**
     * @returns 窗口名字；继承的类需要重写此方法（如 home_view / fight_view）
     */
    public getViewName(): string {
        return "viewObject";
    }

    public getPreview(): ViewObject | null {
        return this.prev;
    }
}
