import { _decorator, Component } from "cc";
import { computeCameraOffset, DEFAULT_HOME_VIEWPORT, HomeViewport } from "../../game/home/HomeCamera";

const { ccclass, property } = _decorator;

/**
 * 地图根节点上的摄像机跟随组件：
 * 通过平移地图根节点实现「摄像机跟随主角滚动」，并限制在地图边界内。
 * 离屏缓冲/平滑跟随使用指数插值，避免镜头抖动。
 */
@ccclass("CameraFollow")
export class CameraFollow extends Component {
    @property
    public mapWidth: number = 2250;

    @property
    public mapHeight: number = 4002;

    @property
    public topHudHeight: number = 170;

    @property
    public bottomHudHeight: number = 300;

    /** 跟随平滑速度（越大越紧，<=0 表示立即贴合） */
    @property
    public followSpeed: number = 9;

    private _viewport: HomeViewport = { ...DEFAULT_HOME_VIEWPORT };
    private _targetX = 0;
    private _targetY = 0;
    private _hasTarget = false;

    /** 由视图在拿到真实可见尺寸后调用 */
    public setViewport(viewWidth: number, viewHeight: number): void {
        this._viewport = {
            viewWidth,
            viewHeight,
            topHudHeight: this.topHudHeight,
            bottomHudHeight: this.bottomHudHeight,
        };
        if (this._hasTarget) {
            this.snapTo(this._targetX, this._targetY);
        }
    }

    public get viewport(): HomeViewport {
        return this._viewport;
    }

    /** 立即把镜头对准目标世界坐标 */
    public snapTo(worldX: number, worldY: number): void {
        this._targetX = worldX;
        this._targetY = worldY;
        this._hasTarget = true;
        const offset = computeCameraOffset(worldX, worldY, this.mapWidth, this.mapHeight, this._viewport);
        this.node.setPosition(offset.x, offset.y, 0);
    }

    /** 每帧跟随目标世界坐标 */
    public follow(worldX: number, worldY: number, dt: number): void {
        if (!this._hasTarget) {
            this.snapTo(worldX, worldY);
            return;
        }
        this._targetX = worldX;
        this._targetY = worldY;
        const offset = computeCameraOffset(worldX, worldY, this.mapWidth, this.mapHeight, this._viewport);
        const pos = this.node.position;
        let k = 1;
        if (this.followSpeed > 0 && dt > 0) {
            k = 1 - Math.exp(-this.followSpeed * dt);
        }
        if (k >= 1) {
            this.node.setPosition(offset.x, offset.y, 0);
            return;
        }
        const nx = pos.x + (offset.x - pos.x) * k;
        const ny = pos.y + (offset.y - pos.y) * k;
        this.node.setPosition(nx, ny, 0);
    }
}
