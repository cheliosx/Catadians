import { _lang } from "./_language";
import { _building } from "./_building";
import { _hero } from "./_hero";
import { _example } from "./_example";
import { _wave } from "./_wave";
import { _monster } from "./_monster";
import { _function } from "./_function";

/***
* 该文件由工具自动生成，请勿手动修改
*/
/** 单个表格文件的数据入口需要实现的契约 */
interface ITableContainer {
    load(data: any): void;
}

export class ExcelData {
    /** 当前语言码，如 zh-Hans / en-US */
    protected _langCode: string = "zh-Hans";

    protected readonly _building: _building = new _building();
    protected readonly _hero: _hero = new _hero();
    protected readonly _example: _example = new _example();
    protected readonly _wave: _wave = new _wave();
    protected readonly _monster: _monster = new _monster();
    protected readonly _function: _function = new _function();

    /** 文件名 -> 数据入口 */
    protected readonly _files: Record<string, ITableContainer> = {
        building: this._building,
        hero: this._hero,
        example: this._example,
        wave: this._wave,
        monster: this._monster,
        function: this._function,
    };

    /**
     * 加载一个表格文件的 JSON（文件名不区分大小写）
     * @param fileName 文件名（输出名，如 "example"）
     * @param data 该文件对应的 JSON
     */
    public init(fileName: string, data: any): void {
        const file = this._files[fileName.toLowerCase()];
        if (file === undefined) {
            throw new Error(`ExcelData: 未找到配置文件 "${fileName}"`);
        }
        file.load(data);
    }

    /**
     * 初始化多语言
     * @param lang 语言码，如 "zh-Hans" / "en-US"
     * @param texts 该语言的 key -> 文本
     */
    public initLanguage(lang: string, texts: Record<string, string>): void {
        this._langCode = lang;
        _lang.load(texts);
    }

    /** 当前语言码 */
    public get lang(): string {
        return this._langCode;
    }

    public get building(): _building {
        return this._building;
    }

    public get hero(): _hero {
        return this._hero;
    }

    public get example(): _example {
        return this._example;
    }

    public get wave(): _wave {
        return this._wave;
    }

    public get monster(): _monster {
        return this._monster;
    }

    public get function(): _function {
        return this._function;
    }
}

