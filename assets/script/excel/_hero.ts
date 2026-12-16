import { _parseKey } from "./_runtime";

/***
* 该文件由工具自动生成，请勿手动修改
*/

/** 角色升级 */
export class _heroLevel {
    /** 原始行文本；首次解析后置空以释放内存 */
    public _data: string | null;
    private _object: any[] | null = null;

    constructor(data: string) {
        this._data = data;
    }

    /** 首次访问字段时才解析本行 */
    private get objects(): any[] {
        let values = this._object;
        if (values === null) {
            const data = this._data;
            if (data === null) {
                throw new Error("_heroLevel: 原始数据已释放，无法再解析");
            }

            values = JSON.parse(data) as any[];
            this._object = values;
            this._data = null;
        }

        return values;
    }

    /** 等级 */
    get id(): number {
        return this.objects[0];
    }

    /** 称号 */
    get title(): string {
        return this.objects[1];
    }

    /** 升级所需经验 */
    get expToNext(): number {
        return this.objects[2];
    }

    /** 耐力 */
    get stamina(): number {
        return this.objects[3];
    }

    /** 攻击强度 */
    get attackPower(): number {
        return this.objects[4];
    }

    /** 护甲 */
    get armor(): number {
        return this.objects[5];
    }

    /** 暴击率(%) */
    get critRate(): number {
        return this.objects[6];
    }

    /** 急速(%) */
    get hasteRate(): number {
        return this.objects[7];
    }

    /** 移动速度 */
    get moveSpeed(): number {
        return this.objects[8];
    }

    /** 说明 */
    get desc(): string {
        return this.objects[9];
    }
}

/** 角色升级 */
export class _heroLevelMap {
    /** 原始行数据，按需解析 */
    private _rows: string[] = [];

    /** 主键 -> 行号 */
    private _index: Map<number, number> = new Map();

    /** 已访问过的行（只缓存用到的实体） */
    private _data: Map<number, _heroLevel> = new Map();

    public init(_data: any): void {
        this._rows = _data || [];
        this._index = new Map();
        this._data = new Map();

        for (let i = 0; i < this._rows.length; i++) {
            this._index.set(_parseKey(this._rows[i]), i);
        }
    }

    public get count(): number {
        return this._rows.length;
    }

    /** 按主键取一行：定位到行号后才创建实体并解析 */
    public findById(id: number): Readonly<_heroLevel> | undefined {
        const cached = this._data.get(id);
        if (cached !== undefined) {
            return cached;
        }

        const row = this._index.get(id);
        if (row === undefined) {
            return undefined;
        }

        const entity = new _heroLevel(this._rows[row]);
        this._data.set(id, entity);
        return entity;
    }

    /** 全表遍历：逐行创建实体，不驻留 */
    public forEach(callback: (row: _heroLevel, index: number) => void): void {
        for (let i = 0; i < this._rows.length; i++) {
            callback(new _heroLevel(this._rows[i]), i);
        }
    }
}

/** C-角色升级[hero] */
export class _hero {
    /** 角色升级 */
    public heroLevelMap: _heroLevelMap = new _heroLevelMap();

    public load(data: any): void {
        this.heroLevelMap.init(data.heroLevel);
    }
}
