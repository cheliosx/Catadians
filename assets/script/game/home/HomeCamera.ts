/**
 * 主界面摄像机/地图滚动计算（纯 TS，零 Cocos 依赖，便于仿真单测）。
 *
 * 约定：
 * - 地图根节点中心对应世界坐标 (0,0)，尺寸 mapWidth × mapHeight；
 * - 屏幕可视区域为 viewWidth × viewHeight（以屏幕中心为原点）；
 * - 顶部/底部 HUD 分别遮住 topHudHeight / bottomHudHeight 高度，中间空闲区域用于观察地图；
 * - 摄像机把「焦点」显示在空闲区域的中心（屏幕坐标 (0, focusScreenY)），
 *   并把焦点限制在地图范围内，使空闲区域不露出地图之外的空白。
 */

export interface HomeViewport {
    viewWidth: number;
    viewHeight: number;
    topHudHeight: number;
    bottomHudHeight: number;
}

export interface CameraOffset {
    /** 地图根节点应设置的局部坐标 x */
    x: number;
    /** 地图根节点应设置的局部坐标 y */
    y: number;
    /** 摄像机焦点世界坐标 */
    focusX: number;
    /** 摄像机焦点世界坐标 */
    focusY: number;
    /** 空闲区域中心在屏幕上的 y 偏移 */
    focusScreenY: number;
}

export const DEFAULT_HOME_VIEWPORT: HomeViewport = {
    viewWidth: 750,
    viewHeight: 1334,
    topHudHeight: 170,
    bottomHudHeight: 300,
};

function clamp(v: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, v));
}

/** 空闲区域（未被顶部/底部 HUD 遮挡的地图可视区域）在世界坐标中的半高 */
export function freeRegionHalfHeight(viewport: HomeViewport): number {
    return Math.max(1, viewport.viewHeight - viewport.topHudHeight - viewport.bottomHudHeight) / 2;
}

/** 空闲区域中心在屏幕上的 y 偏移（底部 HUD 更高，因此为正数） */
export function focusScreenY(viewport: HomeViewport): number {
    return (viewport.bottomHudHeight - viewport.topHudHeight) / 2;
}

/**
 * 根据主角世界坐标计算地图根节点偏移：主角会尽量保持在空闲区域中心，
 * 靠近地图边缘时焦点被夹紧在地图范围内。
 */
export function computeCameraOffset(
    targetX: number,
    targetY: number,
    mapWidth: number,
    mapHeight: number,
    viewport: HomeViewport,
): CameraOffset {
    const viewWidth = Math.max(1, viewport.viewWidth);
    const viewHeight = Math.max(1, viewport.viewHeight);
    const halfW = viewWidth / 2;
    const freeHalf = freeRegionHalfHeight(viewport);
    const screenY = focusScreenY(viewport);

    const minFocusX = -mapWidth / 2 + halfW;
    const maxFocusX = mapWidth / 2 - halfW;
    const minFocusY = -mapHeight / 2 + freeHalf;
    const maxFocusY = mapHeight / 2 - freeHalf;

    // 地图比视口还小时无法夹紧，直接居中，避免 min > max
    const focusX = minFocusX > maxFocusX ? 0 : clamp(targetX, minFocusX, maxFocusX);
    const focusY = minFocusY > maxFocusY ? 0 : clamp(targetY, minFocusY, maxFocusY);

    // 地图根节点位置 = -(焦点 - 屏幕锚点) 的等价换算
    return {
        x: -focusX,
        y: screenY - focusY,
        focusX,
        focusY,
        focusScreenY: screenY,
    };
}

/** 世界坐标点在当前地图偏移下的屏幕坐标（供测试/调试） */
export function worldToScreen(worldX: number, worldY: number, offset: CameraOffset): { x: number; y: number } {
    return { x: worldX + offset.x, y: worldY + offset.y };
}
