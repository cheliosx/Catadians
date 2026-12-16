import { assetManager, JsonAsset } from "cc";
import { ExcelData } from "../excel/ExcelData";

/**
 * 表格配置扩展：负责从 bundle "excel" 加载 ExcelToGame 导出的全部 JSON 表与多语言文本。
 *
 * 使用前需把 assets/excel 目录设置为 Asset Bundle（bundle 名 excel），
 * 表格 JSON 与 l10n 资源由 tools/export-excel.mjs 自动同步到该目录。
 */
export class ExcelDataEx extends ExcelData {
    private _loaded = false;

    public async load(): Promise<boolean> {
        if (this._loaded) {
            return true;
        }
        const ok = await this.loadJsonFile();
        this._loaded = ok;
        return ok;
    }

    /** 生成 ExcelData 里登记的表文件名列表（如 example / function） */
    private getTableNames(): string[] {
        const files = (this as any)._files as Record<string, unknown>;
        return files ? Object.keys(files) : [];
    }

    private loadJsonFile(): Promise<boolean> {
        return new Promise<boolean>((resolve) => {
            assetManager.loadBundle("excel", (err, bundle) => {
                if (err || !bundle) {
                    console.error("[ExcelDataEx] 载入 excel bundle 失败，请确认 assets/excel 已设为 Asset Bundle", err);
                    resolve(false);
                    return;
                }
                const names = this.getTableNames();
                if (names.length === 0) {
                    resolve(true);
                    return;
                }
                try {
                    bundle.load(names, JsonAsset, (loadErr: Error | null, assets: JsonAsset[] | null) => {
                        if (loadErr || !assets) {
                            console.error("[ExcelDataEx] 载入配置 JSON 失败:", loadErr);
                            resolve(false);
                            return;
                        }
                        for (let i = 0; i < names.length; i++) {
                            const asset = assets[i];
                            if (asset && asset.json) {
                                this.init(names[i], asset.json);
                            }
                        }
                        this.loadLanguage(bundle);
                        resolve(true);
                    });
                } catch (e) {
                    console.error("[ExcelDataEx] 读取表格异常:", e);
                    resolve(false);
                }
            });
        });
    }

    /** 载入中文多语言文本（缺失不阻塞主流程） */
    private loadLanguage(bundle: any): void {
        bundle.load("l10n/zh-Hans", JsonAsset, (err: Error | null, asset: JsonAsset | null) => {
            if (err || !asset || !asset.json) {
                return;
            }
            this.initLanguage("zh-Hans", asset.json as Record<string, string>);
        });
    }
}
