import { _parseKey } from "./_runtime";

/***
* 该文件由工具自动生成，请勿手动修改
*/

/** 功能模块 */
export class _functionEntity {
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
                throw new Error("_functionEntity: 原始数据已释放，无法再解析");
            }

            values = JSON.parse(data) as any[];
            this._object = values;
            this._data = null;
        }

        return values;
    }

    /** 功能id */
    get id(): number {
        return this.objects[0];
    }

    /** 客户端资源路径 */
    get path(): string {
        return this.objects[1];
    }

    /** 是否需要进行预加载 */
    get load(): number {
        return this.objects[2];
    }

    /** 是否单例模式 */
    get instance(): number {
        return this.objects[3];
    }

    /** 且开启条件 */
    get open(): any[] {
        return this.objects[4] as any[];
    }

    /** 或者开启条件 */
    get otherOpen(): any[] {
        return this.objects[5] as any[];
    }

    /** 未解锁是否显示 */
    get show(): string {
        return this.objects[6];
    }

    /** 功能未解锁时的点击提示 */
    get openTips(): string {
        return this.objects[7];
    }

    /** 通用动态表现 */
    get Spine(): number {
        return this.objects[8];
    }
}

/** 主界面入口 */
export class _entrance {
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
                throw new Error("_entrance: 原始数据已释放，无法再解析");
            }

            values = JSON.parse(data) as any[];
            this._object = values;
            this._data = null;
        }

        return values;
    }

    /** id */
    get id(): number {
        return this.objects[0];
    }

    /** 功能id */
    get function(): number {
        return this.objects[1];
    }

    /** 功能名字 */
    get name(): string {
        return this.objects[2];
    }

    /** 展示位置 */
    get location(): number {
        return this.objects[3];
    }

    /** 入口图标 */
    get icon(): string {
        return this.objects[4];
    }

    /** 排行 */
    get row(): string {
        return this.objects[5];
    }

    /** 排序权重 */
    get sort(): string {
        return this.objects[6];
    }

    /** 红点id */
    get red(): number {
        return this.objects[7];
    }

    /** 入口动画 */
    get spine(): string {
        return this.objects[8];
    }
}

/** 功能预告 */
export class _foreshow {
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
                throw new Error("_foreshow: 原始数据已释放，无法再解析");
            }

            values = JSON.parse(data) as any[];
            this._object = values;
            this._data = null;
        }

        return values;
    }

    /** id */
    get id(): number {
        return this.objects[0];
    }

    /** 解锁文本 */
    get text(): string {
        return this.objects[1];
    }

    /** 展示id */
    get hero(): number {
        return this.objects[2];
    }

    /** 触发条件 */
    get open(): number[] {
        return this.objects[3] as number[];
    }

    /** 结束条件 */
    get over(): number[] {
        return this.objects[4] as number[];
    }

    /** 隐藏文本 */
    get show(): number {
        return this.objects[5];
    }
}

/** 功能模块 */
export class _functionEntityMap {
    /** 原始行数据，按需解析 */
    private _rows: string[] = [];

    /** 主键 -> 行号 */
    private _index: Map<number, number> = new Map();

    /** 已访问过的行（只缓存用到的实体） */
    private _data: Map<number, _functionEntity> = new Map();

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
    public findById(id: number): Readonly<_functionEntity> | undefined {
        const cached = this._data.get(id);
        if (cached !== undefined) {
            return cached;
        }

        const row = this._index.get(id);
        if (row === undefined) {
            return undefined;
        }

        const entity = new _functionEntity(this._rows[row]);
        this._data.set(id, entity);
        return entity;
    }

    /** 全表遍历：逐行创建实体，不驻留 */
    public forEach(callback: (row: _functionEntity, index: number) => void): void {
        for (let i = 0; i < this._rows.length; i++) {
            callback(new _functionEntity(this._rows[i]), i);
        }
    }
}

/** 主界面入口 */
export class _entranceMap {
    /** 原始行数据，按需解析 */
    private _rows: string[] = [];

    /** 主键 -> 行号 */
    private _index: Map<number, number> = new Map();

    /** 已访问过的行（只缓存用到的实体） */
    private _data: Map<number, _entrance> = new Map();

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
    public findById(id: number): Readonly<_entrance> | undefined {
        const cached = this._data.get(id);
        if (cached !== undefined) {
            return cached;
        }

        const row = this._index.get(id);
        if (row === undefined) {
            return undefined;
        }

        const entity = new _entrance(this._rows[row]);
        this._data.set(id, entity);
        return entity;
    }

    /** 全表遍历：逐行创建实体，不驻留 */
    public forEach(callback: (row: _entrance, index: number) => void): void {
        for (let i = 0; i < this._rows.length; i++) {
            callback(new _entrance(this._rows[i]), i);
        }
    }
}

/** 功能预告 */
export class _foreshowMap {
    /** 原始行数据，按需解析 */
    private _rows: string[] = [];

    /** 主键 -> 行号 */
    private _index: Map<number, number> = new Map();

    /** 已访问过的行（只缓存用到的实体） */
    private _data: Map<number, _foreshow> = new Map();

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
    public findById(id: number): Readonly<_foreshow> | undefined {
        const cached = this._data.get(id);
        if (cached !== undefined) {
            return cached;
        }

        const row = this._index.get(id);
        if (row === undefined) {
            return undefined;
        }

        const entity = new _foreshow(this._rows[row]);
        this._data.set(id, entity);
        return entity;
    }

    /** 全表遍历：逐行创建实体，不驻留 */
    public forEach(callback: (row: _foreshow, index: number) => void): void {
        for (let i = 0; i < this._rows.length; i++) {
            callback(new _foreshow(this._rows[i]), i);
        }
    }
}

/** G_功能模块[function] */
export class _function {
    /** 功能模块 */
    public functionEntityMap: _functionEntityMap = new _functionEntityMap();
    /** 主界面入口 */
    public entranceMap: _entranceMap = new _entranceMap();
    /** 功能预告 */
    public foreshowMap: _foreshowMap = new _foreshowMap();

    public load(data: any): void {
        this.functionEntityMap.init(data.functionEntity);
        this.entranceMap.init(data.entrance);
        this.foreshowMap.init(data.foreshow);
    }
}
