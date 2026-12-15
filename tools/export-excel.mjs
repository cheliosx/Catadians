#!/usr/bin/env node
/**
 * 一键导表：ExcelToGame 导出 → 同步到 Cocos 资产目录。
 *
 * 用法：
 *   node tools/export-excel.mjs
 *
 * 前置：
 *   cd tools/ExcelToGame && dotnet build -c Release   （仅首次/工具更新后需要）
 *
 * 输入：表格管理/数值表/*.xlsx
 * 输出：
 *   表格管理/导出/            （工具原始产物）
 *   assets/excel/*.json       （运行时配置 JSON）
 *   assets/script/excel/*.ts  （强类型读取类，工具生成，禁止手改）
 *   assets/excel/l10n/*.json  （多语言）
 *
 * 注：这里不用 fs.cpSync，改用 readdirSync + copyFileSync 递归拷贝
 *     （本机 Node 22 环境下 cpSync 拷贝含中文路径目录会静默退出 127）。
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const toolDll = resolve(root, "tools/ExcelToGame/bin/Release/net8.0/ExcelToGame.dll");
const excelDir = resolve(root, "表格管理/数值表");
const outDir = resolve(root, "表格管理/导出");

/** 递归拷贝目录内容（dst 不存在时自动创建） */
function copyDir(src, dst) {
    mkdirSync(dst, { recursive: true });
    const entries = readdirSync(src, { withFileTypes: true });
    for (const entry of entries) {
        const from = join(src, entry.name);
        const to = join(dst, entry.name);
        if (entry.isDirectory()) {
            copyDir(from, to);
        } else {
            copyFileSync(from, to);
        }
    }
}

if (!existsSync(toolDll)) {
    console.error("[export-excel] 未找到 ExcelToGame.dll，请先执行：cd tools/ExcelToGame && dotnet build -c Release");
    process.exit(1);
}
if (!existsSync(excelDir)) {
    console.error("[export-excel] 未找到表格目录：表格管理/数值表");
    process.exit(1);
}

// 清空上次导出，避免已删除的表残留
rmSync(outDir, { recursive: true, force: true });

const result = spawnSync(
    "dotnet",
    [toolDll, excelDir, outDir, "--target", "client", "--lang", "ts"],
    { cwd: root, encoding: "utf8" },
);
if (result.stdout) {
    process.stdout.write(result.stdout);
}
if (result.stderr) {
    process.stderr.write(result.stderr);
}
if (result.error) {
    console.error("[export-excel] 调用 ExcelToGame 失败：", result.error.message);
    process.exit(1);
}
if (result.status !== 0) {
    console.error(`[export-excel] ExcelToGame 退出码：${result.status}`);
    process.exit(result.status ?? 1);
}

const mappings = [
    [resolve(outDir, "Json"), resolve(root, "assets/excel")],
    [resolve(outDir, "TS"), resolve(root, "assets/script/excel")],
    [resolve(outDir, "i10n"), resolve(root, "assets/excel/l10n")],
];
for (const [src, dst] of mappings) {
    if (existsSync(src)) {
        copyDir(src, dst);
    }
}

console.log("\n[export-excel] 完成：Json → assets/excel | TS → assets/script/excel | i18n → assets/excel/l10n");
