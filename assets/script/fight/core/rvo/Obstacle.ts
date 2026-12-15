import { Vec2 } from "../math/Vec2";
export class Obstacle {
    next: Obstacle;
    previous: Obstacle;
    direction: Vec2;
    point: Vec2;
    id: number;
    convex: boolean;
}

export class Line {
    point: Vec2;
    direction: Vec2;
}

export class KeyValuePair<K, V> {
    key: K;
    value: V;
    constructor(key: K, value: V) {
        this.key = key;
        this.value = value;
    }
}
