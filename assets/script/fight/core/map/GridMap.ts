import { Vec2 } from "../math/Vec2";
import { AStarPathfinder } from "../path/AStar";
import { RVOSimulator } from "../rvo/RVOSimulator";
import { detectMapCollisions, transformPolygons } from "./MapCollision";

/** 地图元素类型（玩法层约定；1/2 沿用旧工程） */
export enum GridMapElementType {
    /** 出怪点：周围禁止建造 */
    Spawn = 1,
    /** 矿点：不可建造 */
    Mine = 2,
}

/** 地图元素（出怪点 / 矿点等） */
export interface GridMapElement {
    id?: number;
    /** 元素类型，见 GridMapElementType */
    type: number;
    /** 元素碰撞范围，数组前两位为宽高 */
    collisionArea?: number[];
    x: number;
    y: number;
}

/** 地图数据（由关卡配置/地图编辑器产出） */
export interface GridMapData {
    /** 地图尺寸（单位：格） */
    size: { width: number; height: number };
    /** 碰撞多边形列表（每个多边形为 {x,y} 顶点数组） */
    collides: PointLike[][];
    /** 地图元素 */
    element?: GridMapElement[];
    /** 运行时产物：由多边形生成的碰撞网格，1=碰撞 */
    collideMap?: number[][];
}

interface PointLike {
    x: number;
    y: number;
}

export interface GridMapOptions {
    /** 接入 RVO 时，构造阶段把多边形障碍注册进 RVOSimulator */
    rvo?: RVOSimulator;
    /** 当前帧号提供者：用于限制同一帧只做一次 A* 寻路（旧工程 sim.frameIndex 限流的替代） */
    getFrameIndex?: () => number;
}

/**
 * 网格地图（纯逻辑层）。
 *
 * 由旧工程 FMap 规范化而来：
 * - 解除对 FSimulator / FightType / excel `_mapElememt` 的依赖，数据改为本文件内定义的结构；
 * - 保留原有行为：屏幕坐标 ↔ 格子坐标、A* 寻路 + 缓存 + 同帧限流、建筑占地、障碍增删；
 * - 去除死代码与被注释掉的旧实现。
 *
 * 坐标系：网格坐标 (gx, gy) 以左上角为原点，gy 向下；
 * 逻辑/屏幕坐标以地图中心为原点，y 向上。
 */
export class GridMap {
    /** 单个瓦片边长（像素） */
    public static readonly TILE_SIZE = 32;

    public readonly mapData: GridMapData;
    public readonly aStar: AStarPathfinder;
    /** 地图中心相对左/上边界的像素距离（用于网格 ↔ 逻辑坐标换算） */
    public readonly centerScreenX: number;
    public readonly centerScreenY: number;
    /** 建筑放置碰撞图（1=不可放置），可随建筑增删动态变化 */
    public buildCollide: number[][];

    private readonly _getFrameIndex: (() => number) | null;
    private readonly _pathCache: Map<string, Vec2[] | null> = new Map();
    private _lastFindFrame = -1;

    constructor(mapData: GridMapData, options: GridMapOptions = {}) {
        this.mapData = mapData;
        this._getFrameIndex = options.getFrameIndex ?? null;

        this.centerScreenX = (mapData.size.width * GridMap.TILE_SIZE) / 2;
        this.centerScreenY = (mapData.size.height * GridMap.TILE_SIZE) / 2;

        const polygons = transformPolygons(mapData.collides ?? []);
        const collideMap = detectMapCollisions(
            polygons,
            GridMap.TILE_SIZE,
            mapData.size,
            this.centerScreenX,
            this.centerScreenY,
        );
        mapData.collideMap = collideMap;
        this.buildCollide = collideMap.map((row) => row.slice());

        this.markElementCells(mapData.element ?? []);

        this.aStar = new AStarPathfinder(collideMap);

        if (options.rvo) {
            for (const polygon of polygons) {
                options.rvo.addObstacle(polygon);
            }
            options.rvo.processObstacles();
        }
    }

    /** 出怪点与矿点所在格禁止建造 */
    private markElementCells(elements: GridMapElement[]): void {
        for (const element of elements) {
            const grid = this.screenToGrid(element.x, element.y);
            const row = this.buildCollide[grid.y];
            if (!row) {
                continue;
            }
            if (element.type === GridMapElementType.Spawn) {
                row[grid.x] = 1;
                const area = element.collisionArea;
                if (!area || area.length < 2) {
                    continue;
                }
                const w = Math.ceil(area[0] / 2);
                const h = Math.ceil(area[1] / 2);
                for (let i = -w; i <= w; i++) {
                    for (let j = -h; j <= h; j++) {
                        const targetRow = this.buildCollide[grid.y + j];
                        if (targetRow && grid.x + i >= 0 && grid.x + i < targetRow.length) {
                            targetRow[grid.x + i] = 1;
                        }
                    }
                }
            } else if (element.type === GridMapElementType.Mine) {
                row[grid.x] = 1;
            }
        }
    }

    /**
     * 逻辑坐标（屏幕坐标）→ 格子坐标（带边界钳制）。
     */
    public screenToGrid(screenX: number, screenY: number): { x: number; y: number } {
        const raw = this.screenToGridRaw(screenX, screenY);
        return {
            x: Math.max(0, Math.min(raw.x, this.mapData.size.width - 1)),
            y: Math.max(0, Math.min(raw.y, this.mapData.size.height - 1)),
        };
    }

    /** 不做边界钳制的内部换算 */
    private screenToGridRaw(screenX: number, screenY: number): { x: number; y: number } {
        const mapX = screenX + this.centerScreenX;
        const mapY = this.centerScreenY - screenY;
        return {
            x: Math.floor(mapX / GridMap.TILE_SIZE),
            y: Math.floor(mapY / GridMap.TILE_SIZE),
        };
    }

    /**
     * 格子坐标 → 逻辑坐标（取格子中心）。
     */
    public gridToScreen(gridX: number, gridY: number): Vec2 {
        const mapX = (gridX + 0.5) * GridMap.TILE_SIZE;
        const mapY = (gridY + 0.5) * GridMap.TILE_SIZE;
        return new Vec2(mapX - this.centerScreenX, this.centerScreenY - mapY);
    }

    /**
     * 从起点到终点寻路。
     *
     * @param start 起点逻辑坐标
     * @param end 终点逻辑坐标
     * @param limit 为 true 时使用缓存，并限制同一帧只计算一次 A*（沿用旧工程语义）
     * @returns 途经点列表（不含起点，末点为 end 本身）；无路径返回 null
     */
    public findPath(
        start: { x: number; y: number },
        end: { x: number; y: number },
        limit: boolean = false,
    ): Vec2[] | null {
        const startGrid = this.screenToGrid(start.x, start.y);
        const endGrid = this.screenToGrid(end.x, end.y);
        const cacheKey = `${startGrid.x},${startGrid.y}-${endGrid.x},${endGrid.y}`;

        if (limit && this._pathCache.has(cacheKey)) {
            const cached = this._pathCache.get(cacheKey);
            return cached ?? null;
        }

        if (limit) {
            const frame = this._getFrameIndex ? this._getFrameIndex() : -1;
            if (frame >= 0 && frame === this._lastFindFrame) {
                return null;
            }
            if (frame >= 0) {
                this._lastFindFrame = frame;
            }
        }

        const pathGrid = this.aStar.findSimplifyPath(
            [startGrid.y, startGrid.x],
            [endGrid.y, endGrid.x],
        );

        let path: Vec2[] | null = null;
        if (pathGrid && pathGrid.length > 0) {
            path = [];
            for (let i = 1; i < pathGrid.length; i++) {
                const cell = pathGrid[i];
                path.push(this.gridToScreen(cell[1], cell[0]));
            }
            path.push(new Vec2(end.x, end.y));
        }

        if (limit) {
            this._pathCache.set(cacheKey, path);
        }
        return path;
    }

    /** 清空寻路缓存（地图障碍变化后调用） */
    public clearPathCache(): void {
        this._pathCache.clear();
    }

    /** 逻辑坐标点是否位于建筑/障碍格内 */
    public isInBuilding(x: number, y: number): boolean {
        const cell = this.screenToGridRaw(x, y);
        const row = this.buildCollide[cell.y];
        return row ? row[cell.x] > 0 : false;
    }

    /**
     * 判断以 (x, y) 为中心、buildingWidth × buildingHeight 大小的建筑能否放置。
     * （沿用旧工程逻辑：边缘内缩 2 像素，遍历覆盖的所有瓦片）
     */
    public canPlaceBuilding(x: number, y: number, buildingWidth: number, buildingHeight: number): boolean {
        const map = this.buildCollide;
        const hbw = buildingWidth / 2;
        const hbh = buildingHeight / 2;

        const startTile = this.screenToGridRaw(x - hbw + 2, y - hbh + 2);
        const endTile = this.screenToGridRaw(x + hbw - 2, y + hbh - 2);

        const startX = startTile.x;
        const startY = endTile.y;
        const endX = endTile.x;
        const endY = startTile.y;

        if (startX < 0 || startY < 0 || endX >= map[0].length || endY >= map.length) {
            return false;
        }

        for (let py = startY; py <= endY; py++) {
            for (let px = startX; px <= endX; px++) {
                if (map[py][px] !== 0) {
                    return false;
                }
            }
        }
        return true;
    }

    /** 将任意位置吸附到所在格子的中心 */
    public findEmptySpace(pos: Vec2): Vec2 {
        const grid = this.screenToGrid(pos.x, pos.y);
        return this.gridToScreen(grid.x, grid.y);
    }

    /** 变更单个格子的占位计数；值为 0 时可通过 */
    private updateMapCollide(grid: { x: number; y: number }, delta: number): void {
        const row = this.buildCollide[grid.y];
        if (!row || grid.x < 0 || grid.x >= row.length) {
            console.error("[GridMap] updateMapCollide grid out of range", grid);
            return;
        }
        row[grid.x] = Math.max(0, row[grid.x] + delta);
    }

    /**
     * 变更一块矩形区域内的占位计数。
     * @param isBarrier 1=占用，-1=释放
     */
    private updateMapObstacle(pos: Vec2, width: number, height: number, isBarrier: number): void {
        const map = this.buildCollide;
        const hbw = width / 2 - 2;
        const hbh = height / 2 - 2;

        const startTile = this.screenToGridRaw(pos.x - hbw, pos.y - hbh);
        const endTile = this.screenToGridRaw(pos.x + hbw, pos.y + hbh);

        // 屏幕 y 向下与网格 y 方向相反：startTile.y >= endTile.y，统一取 min/max 后夹到地图范围。
        const left = Math.max(0, Math.min(startTile.x, endTile.x));
        const right = Math.min(map[0].length - 1, Math.max(startTile.x, endTile.x));
        const top = Math.max(0, Math.min(startTile.y, endTile.y));
        const bottom = Math.min(map.length - 1, Math.max(startTile.y, endTile.y));

        for (let py = top; py <= bottom; py++) {
            for (let px = left; px <= right; px++) {
                this.updateMapCollide({ x: px, y: py }, isBarrier);
            }
        }
    }

    /** 添加障碍（占用一块区域，禁止在此建造） */
    public addObstacle(pos: Vec2, width: number, height: number): void {
        this.updateMapObstacle(pos, width, height, 1);
    }

    /** 移除障碍（释放一块区域） */
    public removeObstacle(pos: Vec2, width: number, height: number): void {
        this.updateMapObstacle(pos, width - 2, height - 2, -1);
    }

    /** 设置/清除单个坐标所在格的障碍标记（设置时若已被占用返回 false） */
    public setObstacle(pos: Vec2, isBarrier: number): boolean {
        const grid = this.screenToGridRaw(pos.x, pos.y);
        if (this.buildCollide[grid.y][grid.x] > 0 && isBarrier > 0) {
            return false;
        }
        this.updateMapCollide(grid, isBarrier);
        return true;
    }
}
