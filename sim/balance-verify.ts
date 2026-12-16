/**
 * 数值表与平衡性验证（纯 Node，不依赖 Cocos）。
 *
 * 运行：
 *   tsc -p sim/tsconfig.json && node sim/dist/sim/balance-verify.js
 */
import { ExcelData } from "../assets/script/excel/ExcelData";
import {
    armorReduction,
    buildGameConfigFromExcel,
    CRIT_DAMAGE_MULTIPLIER,
    effectiveDamage,
    GameConfig,
    heroAttackInterval,
    heroEffectiveDps,
    heroMaxHp,
    MAP_HEIGHT,
    MAP_WIDTH,
} from "../assets/script/game/home/GameConfig";
import { HomeSim } from "../assets/script/game/home/HomeSim";

declare const require: any;
declare const process: any;
declare const __dirname: string;

const fs = require("fs");
const path = require("path");

let passCount = 0;
let failCount = 0;

function section(title: string): void {
    console.log(`\n=== ${title} ===`);
}

function check(cond: boolean, msg: string, detail?: any): void {
    if (cond) {
        passCount++;
        console.log(`  [PASS] ${msg}`);
    } else {
        failCount++;
        console.log(`  [FAIL] ${msg}`, detail === undefined ? "" : detail);
    }
}

function loadExcelData(): ExcelData {
    const excel = new ExcelData();
    const dir = path.resolve(__dirname, "../../../assets/excel");
    for (const name of ["hero", "building", "monster", "wave", "example", "function"]) {
        const file = path.join(dir, name + ".json");
        if (fs.existsSync(file)) {
            excel.init(name, JSON.parse(fs.readFileSync(file, "utf8")));
        }
    }
    return excel;
}

/** 简化模拟：跳过准备倒计时（直接把 countdown 置为 0.01），可选自动升级 */
function simulateToEnd(config: GameConfig, autoUpgrade: boolean): {
    result: string;
    wave: number;
    castleHp: number;
    heroLevel: number;
    kills: number;
    time: number;
    upgraded: string[];
} {
    const sim = new HomeSim(config, {});
    sim.onEvent = () => {};
    const upgradePriority = ["tower", "mage_camp", "castle", "lumber", "mine", "farm", "house"];
    const upgraded: string[] = [];
    let time = 0;
    const dt = 0.05;
    while (time < 1500 && !sim.victory && !sim.gameOver) {
        if (autoUpgrade) {
            for (const id of upgradePriority) {
                const b = sim.findBuilding(id);
                if (!b) continue;
                const cost = sim.getUpgradeCost(id);
                if (cost && sim.canAfford(cost)) {
                    const r = sim.upgradeBuilding(id);
                    if (r.ok) {
                        upgraded.push(`${id}->Lv${b.level}`);
                        break;
                    }
                }
            }
        }
        if (!sim.invasionActive && !sim.victory && !sim.gameOver) {
            sim.countdown = 0.01;
        }
        sim.update(dt);
        time += dt;
    }
    return {
        result: sim.victory ? "victory" : sim.gameOver ? "gameOver" : "timeout",
        wave: sim.wave,
        castleHp: Math.round(sim.castleHp),
        heroLevel: sim.hero.level,
        kills: sim.totalKills,
        time: Math.round(time),
        upgraded,
    };
}

function testTables(config: GameConfig): void {
    section("1. 数值表结构（角色升级/建筑升级/怪物/出怪波次）");
    check(MAP_WIDTH === 2250 && MAP_HEIGHT === 4002, "地图尺寸 2250×4002");
    check(config.heroLevels.size === 10, "角色升级表 10 级");
    check(config.buildingByCode.size === 7, "建筑升级表 7 种建筑");
    for (const [code, rows] of config.buildingByCode) {
        check(rows.length === 5 && rows.every((r, i) => r.level === i + 1), `${code} 建筑 5 个等级递增`);
    }
    check(config.monsters.size === 5, "怪物表 5 种怪物");
    check(config.waves.size === 10, "出怪波次表 10 波");
    let groupsOk = true;
    config.waves.forEach((wave) => {
        if (wave.groups.length === 0) groupsOk = false;
        for (const g of wave.groups) {
            if (!config.monsters.has(g.monster) || g.count <= 0 || g.interval <= 0 || ![1, 2, 3, 4].includes(g.portal)) {
                groupsOk = false;
            }
        }
    });
    check(groupsOk, "每波都有出怪组，怪物 id/数量/间隔/出怪口合法");
}

function testWowFormulas(config: GameConfig): void {
    section("2. 魔兽世界风格数值公式");
    check(armorReduction(0, 1) === 0 && armorReduction(-10, 1) === 0, "无护甲不减伤");
    check(armorReduction(100, 1) > 0 && armorReduction(1000, 1) > armorReduction(100, 1), "护甲越高减伤越高");
    check(armorReduction(999999, 1) === 0.75, "护甲减伤上限 75%");
    check(armorReduction(100, 5) < armorReduction(100, 1), "攻击者等级越高，同护甲减伤越低（85×等级+400 公式）");
    check(effectiveDamage(100, 0, 1) === 100, "0 护甲受到全额伤害");
    check(Math.abs(effectiveDamage(100, 100, 1) - 100 * (1 - armorReduction(100, 1))) < 1e-6, "实际伤害 = 原始伤害 × (1 - 减伤)");
    check(CRIT_DAMAGE_MULTIPLIER === 2.0, "暴击造成 200% 伤害（魔兽经典设定）");

    let hpOk = true;
    let monotonic = true;
    let prevDps = 0;
    for (let lv = 1; lv <= config.heroMaxLevel; lv++) {
        const row = config.heroLevels.get(lv)!;
        if (heroMaxHp(row) !== row.stamina * 10) hpOk = false;
        const dps = heroEffectiveDps(row);
        if (dps <= prevDps) monotonic = false;
        prevDps = dps;
        if (heroAttackInterval(row) <= 0) monotonic = false;
    }
    check(hpOk, "角色 1 耐力 = 10 生命值");
    check(monotonic, "角色等级提升时期望 DPS 与属性单调增长");
    const r1 = config.heroLevels.get(1)!;
    const r10 = config.heroLevels.get(10)!;
    check(heroEffectiveDps(r10) > heroEffectiveDps(r1) * 8, "1→10 级期望 DPS 提升超过 8 倍", {
        l1: heroEffectiveDps(r1).toFixed(1),
        l10: heroEffectiveDps(r10).toFixed(1),
    });
    check(r10.hasteRate > r1.hasteRate && r10.critRate > r1.critRate, "高级角色拥有更高暴击与急速");
}

function testBuildingEconomy(config: GameConfig): void {
    section("3. 建筑经济与成长平衡");
    let costGrowthOk = true;
    let statsOk = true;
    for (const [code, rows] of config.buildingByCode) {
        for (let i = 2; i < rows.length; i++) {
            const prev = rows[i - 1];
            const cur = rows[i];
            const prevTotal = prev.costWood + prev.costOre + prev.costFood + prev.costGold;
            const curTotal = cur.costWood + cur.costOre + cur.costFood + cur.costGold;
            if (!(prevTotal > 0 && curTotal > prevTotal && curTotal / prevTotal < 2.2)) {
                costGrowthOk = false;
                console.log(`    cost growth abnormal: ${code} L${prev.level}->${cur.level}`, prevTotal, curTotal);
            }
        }
        const first = rows[0];
        const last = rows[rows.length - 1];
        if (code === "castle" && !(last.hp > first.hp * 2.5 && last.defense > first.defense * 2.5)) statsOk = false;
        if (code === "lumber" && !(last.produceWood > first.produceWood * 5)) statsOk = false;
        if (code === "mine" && !(last.produceOre > first.produceOre * 5)) statsOk = false;
        if (code === "farm" && !(last.produceFood > first.produceFood * 5)) statsOk = false;
        if (code === "tower" && !(last.attackPower > first.attackPower * 5)) statsOk = false;
        if (code === "mage_camp" && !(last.attackPower > first.attackPower * 5)) statsOk = false;
        if (code === "house" && !(last.popCap > first.popCap * 2.5)) statsOk = false;
    }
    check(costGrowthOk, "各建筑升级费用随等级递增且倍率在合理区间（约 1.6 倍）");
    check(statsOk, "各建筑满级属性相对 1 级显著成长");
}

function testMonsterAndWaves(config: GameConfig): void {
    section("4. 怪物与波次难度曲线");
    const m1 = config.monsters.get(1)!;
    const m3 = config.monsters.get(3)!;
    const m4 = config.monsters.get(4)!;
    const m5 = config.monsters.get(5)!;
    check(m5.hp > m4.hp * 2.5 && m5.attackPower > m4.attackPower * 1.5, "BOSS 巨魔首领血量/攻击显著高于精英怪");
    check(m3.moveSpeed > m1.moveSpeed, "暗影狼移速高于史莱姆");

    let prevHp = 0;
    let prevReward = 0;
    let hpMonotonic = true;
    let rewardMonotonic = true;
    let jumpOk = true;
    const notes: string[] = [];
    for (let w = 1; w <= config.waveMax; w++) {
        const wave = config.waves.get(w)!;
        let totalHp = 0;
        let totalCount = 0;
        let armorWeighted = 0;
        for (const g of wave.groups) {
            const m = config.monsters.get(g.monster)!;
            totalHp += m.hp * g.count;
            totalCount += g.count;
            armorWeighted += m.armor * m.hp * g.count;
        }
        const effArmor = totalHp > 0 ? armorWeighted / totalHp : 0;
        const threat = totalHp * (1 + effArmor / 250);
        const reward = wave.rewardWood + wave.rewardOre + wave.rewardFood + wave.rewardGold;
        notes.push(`W${w}: 怪物${totalCount} 总HP${totalHp} 威胁${Math.round(threat)} 奖励${reward}`);
        if (prevHp > 0) {
            const ratio = threat / prevHp;
            if (ratio < 1.1) hpMonotonic = false;
            if (ratio > 2.0) jumpOk = false;
            hpMonotonic = hpMonotonic && ratio >= 1.05;
        }
        if (reward <= prevReward) rewardMonotonic = false;
        prevHp = threat;
        prevReward = reward;
    }
    console.log("    波次曲线:\n    " + notes.join("\n    "));
    check(hpMonotonic, "每波怪物的有效生命威胁逐波递增");
    check(jumpOk, "相邻波次难度增幅平滑（不超过 2 倍，无断崖）");
    check(rewardMonotonic, "每波通关资源奖励逐波递增");
    const w9 = config.waves.get(9)!;
    const w10 = config.waves.get(10)!;
    check(w9.groups.some((g) => g.monster === 5) && w10.groups.some((g) => g.monster === 5), "第 9/10 波出现 BOSS");
    const portalsUsed = new Set<number>();
    config.waves.forEach((w) => w.groups.forEach((g) => portalsUsed.add(g.portal)));
    check(portalsUsed.size === 4, "四个出怪口均被波次使用");

    let prepOk = true;
    config.waves.forEach((w) => {
        if (!(w.prepTime >= 30 && w.prepTime <= 90)) prepOk = false;
    });
    check(prepOk, "每波准备倒计时在 30-90 秒合理范围");
}

function testSimulation(config: GameConfig): void {
    section("5. 全流程战斗模拟（10 波平衡验证）");
    const base = simulateToEnd(config, false);
    console.log("    不升级策略:", JSON.stringify(base));
    check(["victory", "gameOver"].includes(base.result), "无升级策略能在限定时间内产生结果（非卡死）");
    check(base.wave >= 3, "初始 1 级防线至少能撑过前 2 波", base);

    const upgraded = simulateToEnd(config, true);
    console.log("    自动升级策略:", JSON.stringify({ ...upgraded, upgraded: upgraded.upgraded.slice(0, 12) }));
    check(upgraded.result === "victory", "合理自动升级策略可通关全部 10 波", upgraded);
    check(upgraded.heroLevel >= 3, "通关后英雄通过击杀/波次奖励完成升级（角色升级表生效）", upgraded.heroLevel);
    check(upgraded.upgraded.length >= 8, "通关过程中资源足以支撑多次建筑升级（资源产出/奖励平衡）", upgraded.upgraded.length);
    check(upgraded.time > 120, "10 波战斗总时长具备可玩性（>2 分钟）", upgraded.time);
    void CRIT_DAMAGE_MULTIPLIER;
}

function main(): void {
    const excel = loadExcelData();
    const config = buildGameConfigFromExcel(excel);
    testTables(config);
    testWowFormulas(config);
    testBuildingEconomy(config);
    testMonsterAndWaves(config);
    testSimulation(config);

    console.log(`\n================ 数值与平衡验证结果：PASS ${passCount} / FAIL ${failCount} ================`);
    if (failCount > 0) {
        process.exitCode = 1;
    }
}

main();
