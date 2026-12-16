/**
 * 游戏数值配置与平衡公式（纯 TS，零 Cocos 依赖）。
 *
 * 数值体系参考魔兽世界：
 * - 耐力 → 生命值：1 耐力 = 10 生命；
 * - 护甲减伤：DR = armor / (armor + 85 * 攻击者等级 + 400)，上限 75%；
 * - 暴击：造成 200% 伤害；急速：攻击间隔 = 基础间隔 / (1 + 急速/100)；
 * - 建筑/角色成长：成本按 1.6 倍/级增长，属性按约 1.4~1.5 倍/级增长（见 Excel 表）。
 *
 * 所有数值来自 ExcelToGame 导出的表格：
 * - C-角色升级[hero].xlsx     → hero.heroLevelMap
 * - B-建筑升级[building].xlsx → building.buildingLevelMap
 * - G-怪物[monster].xlsx      → monster.monsterInfoMap
 * - G-出怪波次[wave].xlsx     → wave.waveInfoMap / wave.waveSpawnMap
 */

export type ResourceType = "wood" | "ore" | "food" | "gold";
export type ResourceState = Record<ResourceType, number>;
export type ResourceCost = Partial<Record<ResourceType, number>>;
export type BuildingType = "castle" | "house" | "lumber" | "mine" | "farm" | "mage_camp" | "tower";

export const RESOURCE_ORDER: ResourceType[] = ["wood", "ore", "food", "gold"];
export const RESOURCE_LABELS: Record<ResourceType, string> = {
    wood: "木材",
    ore: "矿石",
    food: "食物",
    gold: "金币",
};

// ---------------------------------------------------------------------------
// 世界尺寸与布局
// ---------------------------------------------------------------------------
export const MAP_WIDTH = 2250;
export const MAP_HEIGHT = 4002;
export const MAP_HALF_W = MAP_WIDTH / 2;
export const MAP_HALF_H = MAP_HEIGHT / 2;
export const CASTLE_CENTER = { x: 0, y: 0 };

/** 地图边缘四个出怪口世界坐标（与 home_map.prefab 中 Portal_1..4、地图上四个石拱门位置一致） */
export const PORTALS: Record<number, { x: number; y: number }> = {
    1: { x: -367, y: 1464 },   // 北（石拱门位于上方偏左）
    2: { x: 850, y: 480 },     // 东（石拱门位于右侧偏上）
    3: { x: 414, y: -1544 },   // 南（石拱门位于下方偏右）
    4: { x: -838, y: -486 },   // 西（石拱门位于左侧偏下）
};

/** 初始建筑布局：猫猫城堡位于地图中心 (0,0)，其余 6 座建筑位于地图环绕广场的 6 块泥土空地上 */
export const BUILDING_LAYOUT: Array<{ code: BuildingType; level: number; x: number; y: number }> = [
    { code: "castle", level: 1, x: 0, y: 0 },
    { code: "house", level: 1, x: -352, y: 416 },
    { code: "mage_camp", level: 2, x: 276, y: 376 },
    { code: "lumber", level: 1, x: -516, y: 22 },
    { code: "tower", level: 1, x: 512, y: -178 },
    { code: "mine", level: 1, x: -241, y: -494 },
    { code: "farm", level: 1, x: 308, y: -484 },
];

export const STARTING_RESOURCES: ResourceState = { wood: 220, ore: 140, food: 120, gold: 110 };
export const HERO_START = { x: 0, y: -270 };

// ---------------------------------------------------------------------------
// 战斗/平衡常量
// ---------------------------------------------------------------------------
export const STAMINA_TO_HP = 10;
/** 暴击伤害倍率（200% 伤害） */
export const CRIT_DAMAGE_MULTIPLIER = 2.0;
/** 护甲减伤上限 */
export const MAX_ARMOR_REDUCTION = 0.75;
/** 英雄普通攻击基础间隔（秒），受急速影响 */
export const HERO_BASE_ATTACK_INTERVAL = 1.2;
export const HERO_ATTACK_RANGE = 300;
export const DEFENSE_ATTACK_INTERVAL = 1.0;
/** 防御建筑攻击距离（按新地图尺度：哨塔 700 覆盖城堡整圈与来路，秘术师营地 640 覆盖城堡整圈） */
export const BUILDING_ATTACK_RANGE: Record<string, number> = {
    tower: 700,
    mage_camp: 640,
};
/** 怪物接近到城堡该距离内开始攻击城堡 */
export const CASTLE_STOP_RADIUS = 155;

// ---------------------------------------------------------------------------
// 配置类型
// ---------------------------------------------------------------------------
export interface HeroLevelConfig {
    level: number;
    title: string;
    expToNext: number;
    stamina: number;
    attackPower: number;
    armor: number;
    critRate: number;
    hasteRate: number;
    moveSpeed: number;
    desc: string;
}

export interface BuildingLevelConfig {
    id: number;
    buildingId: number;
    code: BuildingType;
    name: string;
    desc: string;
    level: number;
    maxLevel: number;
    costWood: number;
    costOre: number;
    costFood: number;
    costGold: number;
    produceWood: number;
    produceOre: number;
    produceFood: number;
    attackPower: number;
    hp: number;
    defense: number;
    popCap: number;
    hitRadius: number;
}

export interface MonsterConfig {
    id: number;
    name: string;
    level: number;
    hp: number;
    attackPower: number;
    armor: number;
    moveSpeed: number;
    attackInterval: number;
    expReward: number;
    goldReward: number;
    desc: string;
}

export interface WaveSpawnConfig {
    id: number;
    wave: number;
    monster: number;
    count: number;
    startDelay: number;
    interval: number;
    portal: number;
    desc: string;
}

export interface WaveConfig {
    id: number;
    name: string;
    prepTime: number;
    rewardExp: number;
    rewardWood: number;
    rewardOre: number;
    rewardFood: number;
    rewardGold: number;
    desc: string;
    groups: WaveSpawnConfig[];
}

export interface GameConfig {
    heroLevels: Map<number, HeroLevelConfig>;
    heroMaxLevel: number;
    buildingByCode: Map<BuildingType, BuildingLevelConfig[]>;
    monsters: Map<number, MonsterConfig>;
    waves: Map<number, WaveConfig>;
    waveMax: number;
}

/** 从 ExcelData 构建统一的只读配置（excel 可来自运行时的 _G.excel 或 Node 测试的 ExcelData 实例） */
export function buildGameConfigFromExcel(excel: any): GameConfig {
    if (!excel) {
        throw new Error("GameConfig: excel 数据为空");
    }
    const heroLevels = new Map<number, HeroLevelConfig>();
    excel.hero.heroLevelMap.forEach((row: any) => {
        heroLevels.set(row.id, {
            level: row.id,
            title: row.title,
            expToNext: row.expToNext,
            stamina: row.stamina,
            attackPower: row.attackPower,
            armor: row.armor,
            critRate: row.critRate,
            hasteRate: row.hasteRate,
            moveSpeed: row.moveSpeed,
            desc: row.desc,
        });
    });

    const buildingByCode = new Map<BuildingType, BuildingLevelConfig[]>();
    excel.building.buildingLevelMap.forEach((row: any) => {
        const item: BuildingLevelConfig = {
            id: row.id,
            buildingId: row.buildingId,
            code: row.code as BuildingType,
            name: row.name,
            desc: row.desc,
            level: row.level,
            maxLevel: row.maxLevel,
            costWood: row.costWood,
            costOre: row.costOre,
            costFood: row.costFood,
            costGold: row.costGold,
            produceWood: row.produceWood,
            produceOre: row.produceOre,
            produceFood: row.produceFood,
            attackPower: row.attackPower,
            hp: row.hp,
            defense: row.defense,
            popCap: row.popCap,
            hitRadius: row.hitRadius,
        };
        const list = buildingByCode.get(item.code) || [];
        list.push(item);
        buildingByCode.set(item.code, list);
    });
    buildingByCode.forEach((list) => list.sort((a, b) => a.level - b.level));

    const monsters = new Map<number, MonsterConfig>();
    excel.monster.monsterInfoMap.forEach((row: any) => {
        monsters.set(row.id, {
            id: row.id,
            name: row.name,
            level: row.level,
            hp: row.hp,
            attackPower: row.attackPower,
            armor: row.armor,
            moveSpeed: row.moveSpeed,
            attackInterval: row.attackInterval,
            expReward: row.expReward,
            goldReward: row.goldReward,
            desc: row.desc,
        });
    });

    const waves = new Map<number, WaveConfig>();
    excel.wave.waveInfoMap.forEach((row: any) => {
        waves.set(row.id, {
            id: row.id,
            name: row.name,
            prepTime: row.prepTime,
            rewardExp: row.rewardExp,
            rewardWood: row.rewardWood,
            rewardOre: row.rewardOre,
            rewardFood: row.rewardFood,
            rewardGold: row.rewardGold,
            desc: row.desc,
            groups: [],
        });
    });
    excel.wave.waveSpawnMap.forEach((row: any) => {
        const wave = waves.get(row.wave);
        if (wave) {
            wave.groups.push({
                id: row.id,
                wave: row.wave,
                monster: row.monster,
                count: row.count,
                startDelay: row.startDelay,
                interval: row.interval,
                portal: row.portal,
                desc: row.desc,
            });
        }
    });
    waves.forEach((wave) => wave.groups.sort((a, b) => a.startDelay - b.startDelay || a.id - b.id));

    if (heroLevels.size === 0 || buildingByCode.size === 0 || monsters.size === 0 || waves.size === 0) {
        throw new Error("GameConfig: 配置表数据不完整（hero/building/monster/wave）");
    }
    let heroMaxLevel = 0;
    heroLevels.forEach((row) => {
        if (row.level > heroMaxLevel) {
            heroMaxLevel = row.level;
        }
    });
    let waveMax = 0;
    waves.forEach((wave) => {
        if (wave.id > waveMax) {
            waveMax = wave.id;
        }
    });

    return { heroLevels, heroMaxLevel, buildingByCode, monsters, waves, waveMax };
}

// ---------------------------------------------------------------------------
// 魔兽世界风格数值公式
// ---------------------------------------------------------------------------
/** 护甲减伤比例（0~0.75） */
export function armorReduction(armor: number, attackerLevel: number): number {
    if (!(armor > 0)) {
        return 0;
    }
    const k = 85 * Math.max(1, attackerLevel) + 400;
    return Math.min(MAX_ARMOR_REDUCTION, Math.max(0, armor / (armor + k)));
}

/** 经目标护甲减伤后的实际伤害 */
export function effectiveDamage(rawDamage: number, targetArmor: number, attackerLevel: number): number {
    return Math.max(1, rawDamage * (1 - armorReduction(targetArmor, attackerLevel)));
}

/** 耐力换算最大生命值 */
export function heroMaxHp(row: HeroLevelConfig): number {
    return Math.round(row.stamina * STAMINA_TO_HP);
}

/** 急速影响后的英雄攻击间隔 */
export function heroAttackInterval(row: HeroLevelConfig): number {
    return HERO_BASE_ATTACK_INTERVAL / (1 + Math.max(0, row.hasteRate) / 100);
}

/** 英雄理论期望 DPS（含暴击期望，未计目标护甲） */
export function heroEffectiveDps(row: HeroLevelConfig): number {
    const critFactor = 1 + (Math.max(0, row.critRate) / 100) * (CRIT_DAMAGE_MULTIPLIER - 1);
    return (row.attackPower * critFactor) / heroAttackInterval(row);
}

/** 格式化费用文本，例如 "木材 60 金币 40" */
export function formatCost(cost: ResourceCost | null | undefined): string {
    if (!cost) {
        return "";
    }
    const parts: string[] = [];
    for (const key of RESOURCE_ORDER) {
        const value = cost[key];
        if (value) {
            parts.push(`${RESOURCE_LABELS[key]} ${value}`);
        }
    }
    return parts.join(" ");
}
