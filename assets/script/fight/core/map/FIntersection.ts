import { Vec2 } from "../math/Vec2";


export class FRect {
    x: number = 0;
    y: number = 0;
    width: number = 0;
    height: number = 0;
    constructor(x, y, w, h) {
        this.x = x;
        this.y = y;
        this.width = w;
        this.height = h;
    }
    get xMax(): number {
        return this.x + this.width;
    }

    set xMax(value) {
        this.width = value - this.x;
    }

    get yMax(): number {
        return this.y + this.height;
    }

    set yMax(value) {
        this.height = value - this.y;
    }
    public contains(point: Vec2): boolean {
        return (this.x <= point.x
            && this.x + this.width >= point.x
            && this.y <= point.y
            && this.y + this.height >= point.y);
    }
}

/**
 * @en Test line and line
 * @zh 测试线段与线段是否相交
 */
function lineLine(a1: Readonly<Vec2>, a2: Readonly<Vec2>, b1: Readonly<Vec2>, b2: Vec2): boolean {
    // jshint camelcase:false

    const ua_t = (b2.x - b1.x) * (a1.y - b1.y) - (b2.y - b1.y) * (a1.x - b1.x);
    const ub_t = (a2.x - a1.x) * (a1.y - b1.y) - (a2.y - a1.y) * (a1.x - b1.x);
    const u_b = (b2.y - b1.y) * (a2.x - a1.x) - (b2.x - b1.x) * (a2.y - a1.y);

    if (u_b !== 0) {
        const ua = ua_t / u_b;
        const ub = ub_t / u_b;

        if (ua >= 0 && ua <= 1 && ub >= 0 && ub <= 1) {
            return true;
        }
    }

    return false;
}

const tempR1 = new Vec2(0, 0);
const tempR2 = new Vec2(0, 0);
const tempR3 = new Vec2(0, 0);
const tempR4 = new Vec2(0, 0);



/**
 * @en Test line and polygon
 * @zh 测试线段与多边形是否相交
 */
function linePolygon(a1: Readonly<Vec2>, a2: Readonly<Vec2>, b: readonly Vec2[]): boolean {
    const length = b.length;

    for (let i = 0; i < length; ++i) {
        const b1 = b[i];
        const b2 = b[(i + 1) % length];

        if (lineLine(a1, a2, b1, b2)) return true;
    }

    return false;
}

/**
 * @en Test rect and polygon
 * @zh 测试矩形与多边形是否相交
 */
function rectPolygon(a: Readonly<FRect>, b: readonly Vec2[]): boolean {
    const r0 = tempR1.set(a.x, a.y);
    const r1 = tempR2.set(a.x, a.yMax);
    const r2 = tempR3.set(a.xMax, a.yMax);
    const r3 = tempR4.set(a.xMax, a.y);

    // intersection check
    if (linePolygon(r0, r1, b)) return true;

    if (linePolygon(r1, r2, b)) return true;

    if (linePolygon(r2, r3, b)) return true;

    if (linePolygon(r3, r0, b)) return true;

    // check if a contains b
    for (let i = 0, l = b.length; i < l; ++i) {
        if (a.contains(b[i])) return true;
    }

    // check if b contains a
    if (pointInPolygon(r0, b)) return true;

    if (pointInPolygon(r1, b)) return true;

    if (pointInPolygon(r2, b)) return true;

    if (pointInPolygon(r3, b)) return true;

    return false;
}


/**
 * @en Test whether the point is in the polygon
 * @zh 测试一个点是否在一个多边形中
 */
function pointInPolygon(point: Readonly<Vec2>, polygon: readonly Vec2[]): boolean {
    let inside = false;
    const x = point.x;
    const y = point.y;

    // use some raycasting to test hits
    // https://github.com/substack/point-in-polygon/blob/master/index.js
    const length = polygon.length;

    for (let i = 0, j = length - 1; i < length; j = i++) {
        const xi = polygon[i].x; const yi = polygon[i].y;
        const xj = polygon[j].x; const yj = polygon[j].y;
        const intersect = ((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi);

        if (intersect) inside = !inside;
    }

    return inside;
}

/**
 * 判断点是否在扇形区域内
 * 条件：Q1半径=R+N，Q2半径=N，Q1完全包含Q2
 * @param A 圆心点（自身）
 * @param B 扇形中线方向点（技能目标点）
 * @param C 需要判断的点C（判断的怪物点）
 * @param R 扇形半径
 * @param P 扇形角度（度数）
 * @param N 偏移距离
 * @returns 点C是否在Q1内且不在Q2内
 */
function pointInSectorZone(
    A: Readonly<Vec2>,
    B: Readonly<Vec2>,
    C: Readonly<Vec2>,
    R: number,
    P: number,
    N: number
): boolean {
    // 1. 计算 AB 向量与长度
    const dxAB = B.x - A.x;
    const dyAB = B.y - A.y;
    const lenAB = Math.hypot(dxAB, dyAB);

    // 方向无效，直接返回 false
    if (lenAB < 1e-6) return false;

    // 单位方向向量（A → B）
    const unitX = dxAB / lenAB;
    const unitY = dyAB / lenAB;

    // 2. 计算偏移圆心 A2：从 A 向 B 反方向偏移 N 距离
    const A2 = {
        x: A.x - unitX * N,
        y: A.y - unitY * N
    };

    // 3. 计算 C 相对于 A2 的向量
    const dx = C.x - A2.x;
    const dy = C.y - A2.y;
    const dist = Math.hypot(dx, dy);

    // 4. 角度判断（点在扇形角度范围内）
    const halfAngle = (P * Math.PI) / 360; // 半角（弧度）
    const dot = dx * unitX + dy * unitY;   // 点积
    const cosAngle = dot / dist;           // 夹角余弦值

    // 浮点精度容错
    const clampedCos = Math.max(-1, Math.min(1, cosAngle));
    const inAngle = Math.acos(clampedCos) <= halfAngle + 1e-6;

    // 5. 半径判断（环形区域：N < dist ≤ R+N）
    const outerRadius = R + N;
    const inRing = dist > N - 1e-6 && dist <= outerRadius + 1e-6;

    // 同时满足角度 + 半径
    return inAngle && inRing;
}
const TWO_PI = Math.PI * 2;
const PI = Math.PI;
const EPS = 1e-7;
/**
 * 判断点是否处于扇形内
 * @param P 检测点
 * @param O 圆心
 * @param R 扇形半径
 * @param centerRad 扇形中心线弧度(C1)
 * @param halfOpenRad 扇形单侧半张开弧度(C2)
 * @returns 是否在扇形内部(包含边界)
 */
function isPointInSector(
    P: Vec2,
    O: Vec2,
    R: number,
    centerRad: number,
    halfOpenRad: number
): boolean {
    const dx = P.x - O.x;
    const dy = P.y - O.y;

    const distSq = dx * dx + dy * dy;
    const rSq = R * R;

    if (distSq > rSq + EPS) {
        return false;
    }

    // 圆心点一定在扇形内部
    if (distSq <= EPS) {
        return true;
    }

    const pointRad = Math.atan2(dy, dx);

    let diff = pointRad - centerRad;

    if (diff > PI) {
        diff -= TWO_PI;
    } else if (diff < -PI) {
        diff += TWO_PI;
    }

    return Math.abs(diff) <= halfOpenRad + EPS;
}
/**
 * @en Intersection2D helper class
 * @zh 辅助类，用于测试形状与形状是否相交
 * @class Intersection2D
 */
export default class FIntersection {
    static rectPolygon = rectPolygon;
    static pointInPolygon = pointInPolygon;
    static pointInSectorZone = pointInSectorZone;
    static isPointInSector = isPointInSector;
}
