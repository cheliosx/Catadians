import { Vec2 } from "../math/Vec2";
import FIntersection, { FRect } from "./FIntersection";

export interface PointLike {
    x: number;
    y: number;
}

/**
 * 用多边形障碍生成瓦片碰撞网格。
 *
 * @param polygons 多边形障碍列表（每个多边形是一组顶点）
 * @param blockSize 瓦片边长（像素）
 * @param mapSize 地图尺寸（单位：格）
 * @param hw 地图中心点到左边界距离（像素）
 * @param hh 地图中心点到上边界距离（像素）
 * @returns collisionMap[row][col]：1=有碰撞，0=可通过
 */
export function detectMapCollisions(
    polygons: Vec2[][],
    blockSize: number,
    mapSize: { width: number; height: number },
    hw: number,
    hh: number,
): number[][] {
    const collisionMap: number[][] = Array(mapSize.height)
        .fill(0)
        .map(() => Array(mapSize.width).fill(0));

    for (let row = 0; row < collisionMap.length; row++) {
        for (let col = 0; col < collisionMap[row].length; col++) {
            // 当前瓦片在逻辑坐标系（原点在屏幕中心，y 向上）中的左下角
            const blockX = col * blockSize - hw;
            const blockY = hh - row * blockSize - blockSize;

            for (const polygon of polygons) {
                const rect = new FRect(blockX, blockY, blockSize, blockSize);
                if (FIntersection.rectPolygon(rect, polygon)) {
                    collisionMap[row][col] = 1;
                    break;
                }
            }
        }
    }
    return collisionMap;
}

/**
 * 将原始多边形顶点（{x,y}[]）转换为 Vec2 数组。
 * 同时保证顶点为逆时针顺序（CCW）：RVO2 要求障碍物内部位于每条有向边的左侧，
 * 否则 convex 判定反转会导致避障方向错误。
 */
export function transformPolygons(polygons: PointLike[][]): Vec2[][] {
    const result: Vec2[][] = [];
    for (const points of polygons) {
        const vertices: Vec2[] = [];
        for (const p of points) {
            vertices.push(new Vec2(p.x, p.y));
        }
        if (vertices.length >= 3 && !isCounterClockwise(vertices)) {
            vertices.reverse();
        }
        result.push(vertices);
    }
    return result;
}

/**
 * 用 Shoelace 公式（有向面积）判断多边形顶点是否为逆时针顺序。
 * 正值 = CCW，负值 = CW。
 */
function isCounterClockwise(vertices: Vec2[]): boolean {
    let sum = 0;
    const n = vertices.length;
    for (let i = 0; i < n; i++) {
        const a = vertices[i];
        const b = vertices[(i + 1) % n];
        sum += a.x * b.y - b.x * a.y;
    }
    return sum > 0;
}
