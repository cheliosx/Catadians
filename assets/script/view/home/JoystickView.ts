import { _decorator, Component, EventTouch, Node, UITransform, Vec3 } from "cc";

const { ccclass, property } = _decorator;

/**
 * 虚拟摇杆（挂载于 home_joystick 预制体根节点）：
 * - 触摸/拖动根节点区域，计算相对摇杆中心的归一化方向 (dirX, dirY)（长度 0..1）；
 * - 摇杆帽 knob 被限制在 radius 像素内跟手移动；
 * - 松开后方向归零、摇杆帽回中。方向直接交给 HomeSim.setMoveInput 驱动主角行走。
 */
@ccclass("JoystickView")
export class JoystickView extends Component {
    @property(Node)
    public knob: Node = null;

    /** 摇杆帽最大偏移半径（像素） */
    @property
    public radius: number = 62;

    /** 死区（0..1），小于该幅度视为未推动 */
    @property
    public deadZone: number = 0.12;

    private _dirX = 0;
    private _dirY = 0;
    private _active = false;

    public get dirX(): number {
        return this._dirX;
    }

    public get dirY(): number {
        return this._dirY;
    }

    public get active(): boolean {
        return this._active;
    }

    protected onEnable(): void {
        this.node.on(Node.EventType.TOUCH_START, this.onTouchStart, this);
        this.node.on(Node.EventType.TOUCH_MOVE, this.onTouchMove, this);
        this.node.on(Node.EventType.TOUCH_END, this.onTouchEnd, this);
        this.node.on(Node.EventType.TOUCH_CANCEL, this.onTouchEnd, this);
    }

    protected onDisable(): void {
        this.node.off(Node.EventType.TOUCH_START, this.onTouchStart, this);
        this.node.off(Node.EventType.TOUCH_MOVE, this.onTouchMove, this);
        this.node.off(Node.EventType.TOUCH_END, this.onTouchEnd, this);
        this.node.off(Node.EventType.TOUCH_CANCEL, this.onTouchEnd, this);
        this.reset();
    }

    private onTouchStart(event: EventTouch): void {
        this._active = true;
        this.updateFromTouch(event);
    }

    private onTouchMove(event: EventTouch): void {
        if (!this._active) {
            return;
        }
        this.updateFromTouch(event);
    }

    private onTouchEnd(): void {
        this._active = false;
        this.reset();
    }

    private updateFromTouch(event: EventTouch): void {
        const ui = this.node.getComponent(UITransform);
        if (!ui) {
            return;
        }
        const loc = event.getUILocation();
        const local = ui.convertToNodeSpaceAR(new Vec3(loc.x, loc.y, 0));
        const maxRadius = Math.max(1, this.radius);
        const dx = local.x;
        const dy = local.y;
        const len = Math.sqrt(dx * dx + dy * dy);
        let offsetX = dx;
        let offsetY = dy;
        let normX = 0;
        let normY = 0;
        if (len > 0.0001) {
            const clampedLen = Math.min(len, maxRadius);
            offsetX = (dx / len) * clampedLen;
            offsetY = (dy / len) * clampedLen;
            const ratio = clampedLen / maxRadius;
            if (ratio >= this.deadZone) {
                normX = (dx / len) * ratio;
                normY = (dy / len) * ratio;
            }
        }
        this._dirX = normX;
        this._dirY = normY;
        if (this.knob) {
            this.knob.setPosition(offsetX, offsetY, 0);
        }
    }

    private reset(): void {
        this._dirX = 0;
        this._dirY = 0;
        if (this.knob) {
            this.knob.setPosition(0, 0, 0);
        }
    }
}
