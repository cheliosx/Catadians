/**
 * 二维向量（纯逻辑层）。
 *
 * 供 A* 寻路、RVO2 避让与战斗逻辑共用：
 * - 零 Cocos 引擎依赖、零业务配置依赖；
 * - 保留旧工程 Vector2 的 API 与数值口径（length 保留 5 位小数），行为等价；
 * - 旧 Vector2.ts 依赖 FUtil.keep5Decimals，这里内联同样的 5 位小数处理，解除对业务工具类的依赖。
 */
export class Vec2 {
    public x: number;
    public y: number;

    constructor(x: number = 0, y: number = 0) {
        this.x = x;
        this.y = y;
    }

    public set(x: number, y: number): Vec2 {
        this.x = x;
        this.y = y;
        return this;
    }

    public copy(v: Vec2): Vec2 {
        this.x = v.x;
        this.y = v.y;
        return this;
    }

    public clone(): Vec2 {
        return new Vec2(this.x, this.y);
    }

    public plus(v: Vec2): Vec2 {
        return new Vec2(this.x + v.x, this.y + v.y);
    }

    public minus(v: Vec2): Vec2 {
        return new Vec2(this.x - v.x, this.y - v.y);
    }

    /** 点积 */
    public multiply(v: Vec2): number {
        return this.x * v.x + this.y * v.y;
    }

    public scale(k: number): Vec2 {
        return new Vec2(this.x * k, this.y * k);
    }

    /** 写入 out 并返回（兼容旧 Vector2.substract） */
    public substract(out: Vec2, other: Vec2): Vec2 {
        out.x = this.x - other.x;
        out.y = this.y - other.y;
        return out;
    }

    public lengthSqr(): number {
        return this.x * this.x + this.y * this.y;
    }

    /**
     * 向量长度。
     * 与旧实现保持同一口径：结果保留 5 位小数（跨端一致性）。
     */
    public length(): number {
        const raw = Math.sqrt(this.x * this.x + this.y * this.y);
        return Math.round(raw * 100000) / 100000;
    }

    /**
     * 归一化。
     * @param out 可选输出向量；缺省返回新对象
     */
    public normalize(out?: Vec2): Vec2 {
        if (!out) {
            out = new Vec2(0, 0);
        }
        const len = this.length();
        if (len === 0) {
            return out;
        }
        out.x = this.x / len;
        out.y = this.y / len;
        return out;
    }
}
