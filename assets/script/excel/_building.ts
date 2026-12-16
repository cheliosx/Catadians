import { _parseKey } from "./_runtime";

/***
* 该文件由工具自动生成，请勿手动修改
*/

/** 建筑升级 */
export class _buildingLevel {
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
                throw new Error("_buildingLevel: 原始数据已释放，无法再解析");
            }

            values = JSON.parse(data) as any[];
            this._object = values;
            this._data = null;
        }

        return values;
    }

    /** 唯一id */
    get id(): number {
        return this.objects[0];
    }

    /** 建筑id */
    get buildingId(): number {
        return this.objects[1];
    }

    /** 建筑代码 */
    get code(): string {
        return this.objects[2];
    }

    /** 建筑名称 */
    get name(): string {
        return this.objects[3];
    }

    /** 描述 */
    get desc(): string {
        return this.objects[4];
    }

    /** 等级 */
    get level(): number {
        return this.objects[5];
    }

    /** 最高等级 */
    get maxLevel(): number {
        return this.objects[6];
    }

    /** 升级木材 */
    get costWood(): number {
        return this.objects[7];
    }

    /** 升级矿石 */
    get costOre(): number {
        return this.objects[8];
    }

    /** 升级食物 */
    get costFood(): number {
        return this.objects[9];
    }

    /** 升级金币 */
    get costGold(): number {
        return this.objects[10];
    }

    /** 木材/秒 */
    get produceWood(): number {
        return this.objects[11];
    }

    /** 矿石/秒 */
    get produceOre(): number {
        return this.objects[12];
    }

    /** 食物/秒 */
    get produceFood(): number {
        return this.objects[13];
    }

    /** 攻击强度 */
    get attackPower(): number {
        return this.objects[14];
    }

    /** 建筑生命 */
    get hp(): number {
        return this.objects[15];
    }

    /** 防御(护甲) */
    get defense(): number {
        return this.objects[16];
    }

    /** 人口上限 */
    get popCap(): number {
        return this.objects[17];
    }

    /** 点击半径 */
    get hitRadius(): number {
        return this.objects[18];
    }
}

/** 建筑升级 */
export class _buildingLevelMap {
    /** 原始行数据，按需解析 */
    private _rows: string[] = [];

    /** 主键 -> 行号 */
    private _index: Map<number, number> = new Map();

    /** 已访问过的行（只缓存用到的实体） */
    private _data: Map<number, _buildingLevel> = new Map();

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
    public findById(id: number): Readonly<_buildingLevel> | undefined {
        const cached = this._data.get(id);
        if (cached !== undefined) {
            return cached;
        }

        const row = this._index.get(id);
        if (row === undefined) {
            return undefined;
        }

        const entity = new _buildingLevel(this._rows[row]);
        this._data.set(id, entity);
        return entity;
    }

    /** 全表遍历：逐行创建实体，不驻留 */
    public forEach(callback: (row: _buildingLevel, index: number) => void): void {
        for (let i = 0; i < this._rows.length; i++) {
            callback(new _buildingLevel(this._rows[i]), i);
        }
    }
}

/** B-建筑升级[building] */
export class _building {
    /** 建筑升级 */
    public buildingLevelMap: _buildingLevelMap = new _buildingLevelMap();

    public load(data: any): void {
        this.buildingLevelMap.init(data.buildingLevel);
    }
}
