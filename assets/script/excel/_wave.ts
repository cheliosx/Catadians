import { _parseKey } from "./_runtime";

/***
* 该文件由工具自动生成，请勿手动修改
*/

/** 波次 */
export class _waveInfo {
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
                throw new Error("_waveInfo: 原始数据已释放，无法再解析");
            }

            values = JSON.parse(data) as any[];
            this._object = values;
            this._data = null;
        }

        return values;
    }

    /** 波次 */
    get id(): number {
        return this.objects[0];
    }

    /** 名称 */
    get name(): string {
        return this.objects[1];
    }

    /** 准备时间(秒) */
    get prepTime(): number {
        return this.objects[2];
    }

    /** 通关经验 */
    get rewardExp(): number {
        return this.objects[3];
    }

    /** 通关木材 */
    get rewardWood(): number {
        return this.objects[4];
    }

    /** 通关矿石 */
    get rewardOre(): number {
        return this.objects[5];
    }

    /** 通关食物 */
    get rewardFood(): number {
        return this.objects[6];
    }

    /** 通关金币 */
    get rewardGold(): number {
        return this.objects[7];
    }

    /** 描述 */
    get desc(): string {
        return this.objects[8];
    }
}

/** 波次怪物 */
export class _waveSpawn {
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
                throw new Error("_waveSpawn: 原始数据已释放，无法再解析");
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

    /** 波次 */
    get wave(): number {
        return this.objects[1];
    }

    /** 怪物id */
    get monster(): number {
        return this.objects[2];
    }

    /** 数量 */
    get count(): number {
        return this.objects[3];
    }

    /** 开始延迟(秒) */
    get startDelay(): number {
        return this.objects[4];
    }

    /** 出怪间隔(秒) */
    get interval(): number {
        return this.objects[5];
    }

    /** 出怪口 */
    get portal(): number {
        return this.objects[6];
    }

    /** 备注 */
    get desc(): string {
        return this.objects[7];
    }
}

/** 波次 */
export class _waveInfoMap {
    /** 原始行数据，按需解析 */
    private _rows: string[] = [];

    /** 主键 -> 行号 */
    private _index: Map<number, number> = new Map();

    /** 已访问过的行（只缓存用到的实体） */
    private _data: Map<number, _waveInfo> = new Map();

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
    public findById(id: number): Readonly<_waveInfo> | undefined {
        const cached = this._data.get(id);
        if (cached !== undefined) {
            return cached;
        }

        const row = this._index.get(id);
        if (row === undefined) {
            return undefined;
        }

        const entity = new _waveInfo(this._rows[row]);
        this._data.set(id, entity);
        return entity;
    }

    /** 全表遍历：逐行创建实体，不驻留 */
    public forEach(callback: (row: _waveInfo, index: number) => void): void {
        for (let i = 0; i < this._rows.length; i++) {
            callback(new _waveInfo(this._rows[i]), i);
        }
    }
}

/** 波次怪物 */
export class _waveSpawnMap {
    /** 原始行数据，按需解析 */
    private _rows: string[] = [];

    /** 主键 -> 行号 */
    private _index: Map<number, number> = new Map();

    /** 已访问过的行（只缓存用到的实体） */
    private _data: Map<number, _waveSpawn> = new Map();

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
    public findById(id: number): Readonly<_waveSpawn> | undefined {
        const cached = this._data.get(id);
        if (cached !== undefined) {
            return cached;
        }

        const row = this._index.get(id);
        if (row === undefined) {
            return undefined;
        }

        const entity = new _waveSpawn(this._rows[row]);
        this._data.set(id, entity);
        return entity;
    }

    /** 全表遍历：逐行创建实体，不驻留 */
    public forEach(callback: (row: _waveSpawn, index: number) => void): void {
        for (let i = 0; i < this._rows.length; i++) {
            callback(new _waveSpawn(this._rows[i]), i);
        }
    }
}

/** G-出怪波次[wave] */
export class _wave {
    /** 波次 */
    public waveInfoMap: _waveInfoMap = new _waveInfoMap();
    /** 波次怪物 */
    public waveSpawnMap: _waveSpawnMap = new _waveSpawnMap();

    public load(data: any): void {
        this.waveInfoMap.init(data.waveInfo);
        this.waveSpawnMap.init(data.waveSpawn);
    }
}
