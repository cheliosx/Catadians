import { Vec2 } from "../math/Vec2";


export class RVOMath {

    static RVO_EPSILON = 1e-9;

    static absSq(v: Vec2) {
        return v.multiply(v);
    };

    static normalize(v: Vec2) {
        const length = RVOMath.abs(v);
        return length < this.RVO_EPSILON ? new Vec2(0, 0) : v.scale(1 / length);
    }
    static truncate(x: number): number {
        return Math.round(x * 1000000) / 1000000;
    }

    static distSqPointLineSegment(vector1: Vec2, vector2: Vec2, vector3: Vec2) {
        let aux1 = vector3.minus(vector1);
        let aux2 = vector2.minus(vector1);

        let r = aux1.multiply(aux2) / RVOMath.absSq(aux2);

        if (r < 0) {
            return RVOMath.absSq(aux1);
        }
        else if (r > 1) {
            return RVOMath.absSq(vector3.minus(vector2));
        }
        else {
            return RVOMath.absSq(vector3.minus(vector1.plus(aux2.scale(r))));
        }
    };

    static sqr(p: number) {
        return p * p;
    };

    static det(v1: Vec2, v2: Vec2) {
        return v1.x * v2.y - v1.y * v2.x;
    };

    static abs(v: Vec2) {
        return Math.sqrt(RVOMath.absSq(v));
    };

    static leftOf(a: Vec2, b: Vec2, c: Vec2) {
        return RVOMath.det(a.minus(c), b.minus(a));
    };

}