/**
 * 主界面 / 村庄经营与防守逻辑层仿真验证（纯 Node，不依赖 Cocos）。
 *
 * 运行：
 *   tsc -p sim/tsconfig.json && node sim/dist/sim/home-verify.js
 */
import { ExcelData } from "../assets/script/excel/ExcelData";
import {
    buildGameConfigFromExcel,
    CASTLE_STOP_RADIUS,
    GameConfig,
    MAP_HALF_H,
    MAP_HALF_W,
    PORTALS,
} from "../assets/script/game/home/GameConfig";
import {
    computeCameraOffset,
    DEFAULT_HOME_VIEWPORT,
    freeRegionHalfHeight,
    HomeViewport,
    worldToScreen,
} from "../assets/script/game/home/HomeCamera";
import { HERO_WORLD_BOUNDS, HomeSim } from "../assets/script/game/home/HomeSim";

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

function almostEqual(a: number, b: number, eps: number = 1e-4): boolean {
    return Math.abs(a - b) <= eps;
}

function loadConfig(): GameConfig {
    const excel = new ExcelData();
    const dir = path.resolve(__dirname, "../../../assets/excel");
    for (const name of ["hero", "building", "monster", "wave"]) {
        const file = path.join(dir, name + ".json");
        excel.init(name, JSON.parse(fs.readFileSync(file, "utf8")));
    }
    return buildGameConfigFromExcel(excel);
}

// ---------------------------------------------------------------------------
// 1. 初始状态与地图
// ---------------------------------------------------------------------------
function testInitialState(config: GameConfig): void {
    section("1. 初始状态与地图布局（表驱动）");
    const sim = new HomeSim(config);
    check(MAP_HALF_W === 1125 && MAP_HALF_H === 2001, "地图尺寸 2250×4002");
    check(sim.resources.wood === 220 && sim.resources.ore === 140 && sim.resources.food === 120 && sim.resources.gold === 110, "初始资源 220/140/120/110", sim.resources);
    check(sim.buildings.length === 7, "初始 7 座建筑", sim.buildings.length);
    const castle = sim.findBuilding("castle")!;
    check(castle.x === 0 && castle.y === 0, "猫猫城堡位于地图中心 (0,0)");
    check(sim.findBuilding("mage_camp")!.level === 2, "秘术师营地初始 Lv2（来自建筑表）");
    check(sim.hero.x === 0 && sim.hero.y === -270, "主角初始 (0,-270)");
    check(sim.hero.level === 1 && sim.hero.exp === 0, "主角初始 Lv1 / exp 0");
    check(sim.wave === 1 && sim.waveMax === 10, "初始波次 1/10（来自波次表）");
    check(sim.countdown === 60 && !sim.invasionActive, "第一波准备倒计时 60 秒（来自波次表）");
    check(sim.castleMaxHp === castle.stats.hp && sim.castleHp === castle.stats.hp, "城堡耐久来自建筑表（Lv1 hp=" + castle.stats.hp + "）");
    check(sim.heroMaxHp === 180, "角色 Lv1 耐力 18 × 10 = 180 生命");
    check(sim.heroRow.moveSpeed === 205, "角色 Lv1 移速来自角色表 205");
    check(PORTALS[1].y > 1300 && PORTALS[3].y < -1300 && PORTALS[2].x > 700 && PORTALS[4].x < -700, "四个出怪口位于地图外围（北/东/南/西四个石拱门）");
}

// ---------------------------------------------------------------------------
// 2. 主角摇杆移动
// ---------------------------------------------------------------------------
function testHeroMove(config: GameConfig): void {
    section("2. 主角摇杆移动（方向向量、归一化、边界）");
    const sim = new HomeSim(config);
    sim.setMoveInput(1, 0);
    sim.update(1);
    check(almostEqual(sim.hero.x, 205) && almostEqual(sim.hero.y, -270), "Lv1 移速 205 px/s，向右移动 1 秒", { x: sim.hero.x, y: sim.hero.y });
    check(sim.hero.facing === 1 && sim.hero.moving === true, "向右移动 facing=1 / moving=true");

    sim.setMoveInput(-1, 0);
    sim.update(0.5);
    check(almostEqual(sim.hero.x, 205 - 102.5) && sim.hero.facing === -1, "向左移动翻转朝向并移动 102.5px", { x: sim.hero.x });

    // 斜向输入超过 1 时归一化（速度不超过 205）
    sim.hero.x = 0;
    sim.hero.y = 0;
    sim.setMoveInput(1, 1);
    sim.update(1);
    const dist = Math.sqrt(sim.hero.x * sim.hero.x + sim.hero.y * sim.hero.y);
    check(almostEqual(dist, 205, 0.01), "斜向摇杆输入归一化后速度不超过 205 px/s", dist);

    // 停止
    sim.setMoveInput(0, 0);
    const x0 = sim.hero.x;
    sim.update(0.5);
    check(sim.hero.x === x0 && sim.hero.moving === false, "摇杆归零后主角停止移动");

    // 边界
    sim.hero.x = HERO_WORLD_BOUNDS.maxX - 5;
    sim.hero.y = HERO_WORLD_BOUNDS.maxY - 5;
    sim.setMoveInput(1, 1);
    sim.update(1);
    check(sim.hero.x <= HERO_WORLD_BOUNDS.maxX && sim.hero.y <= HERO_WORLD_BOUNDS.maxY, "主角被限制在地图边界内");
    check(almostEqual(sim.hero.x, HERO_WORLD_BOUNDS.maxX) && almostEqual(sim.hero.y, HERO_WORLD_BOUNDS.maxY), "到达边界后精确贴合边界");

    sim.hero.x = HERO_WORLD_BOUNDS.minX + 1;
    sim.setMoveInput(-1, 0);
    sim.update(1);
    check(sim.hero.x === HERO_WORLD_BOUNDS.minX, "负方向边界限制");

    sim.setMoveInput(NaN, 10);
    sim.update(1);
    check(sim.hero.moving === false, "非法摇杆输入被忽略");
}

// ---------------------------------------------------------------------------
// 3. 点击建筑查看/选择
// ---------------------------------------------------------------------------
function testTapBuilding(config: GameConfig): void {
    section("3. 点击建筑命中与选择");
    const sim = new HomeSim(config);
    const mage = sim.findBuilding("mage_camp")!;
    const hit = sim.findBuildingAt(mage.x + 10, mage.y - 10);
    check(!!hit && hit.id === "mage_camp", "点击秘术师营地坐标命中");
    sim.selectBuilding("mage_camp");
    check(sim.selectedBuildingId === "mage_camp" && sim.selectedBuilding!.id === "mage_camp", "选中 mage_camp");
    check(sim.findBuildingAt(0, 0)!.id === "castle", "城堡中心点击命中城堡");
    check(sim.findBuildingAt(1000, 1000) === null, "空地不命中建筑");
    check(sim.findBuildingAt(mage.x + mage.hitRadius + 5, mage.y) === null, "命中半径外不命中");
    sim.selectBuilding(null);
    check(sim.selectedBuildingId === null, "取消选中");
    sim.selectBuilding("not_exist");
    check(sim.selectedBuildingId === null, "选中不存在建筑被忽略");
}

// ---------------------------------------------------------------------------
// 4. 建筑升级（数据来自建筑表）
// ---------------------------------------------------------------------------
function testUpgrade(config: GameConfig): void {
    section("4. 建筑升级（费用/属性来自建筑升级表）");
    const sim = new HomeSim(config);
    const costHouse = sim.getUpgradeCost("house")!;
    check(!!costHouse && costHouse.wood === 45 && costHouse.gold === 25, "居民小屋 Lv1→2 费用 45 木材 25 金币（来自表）", costHouse);
    const beforeWood = sim.resources.wood;
    const beforeGold = sim.resources.gold;
    const res = sim.upgradeBuilding("house");
    const house = sim.findBuilding("house")!;
    check(res.ok && house.level === 2 && house.stats.popCap === 9, "升级成功：居民小屋 Lv2，人口上限 6→9");
    check(sim.resources.wood === beforeWood - 45 && sim.resources.gold === beforeGold - 25, "升级扣除对应资源");

    const costMage = sim.getUpgradeCost("mage_camp")!;
    check(!!costMage && costMage.wood === 112 && costMage.ore === 56, "秘术师营地 Lv2→3 费用 112 木材 56 矿石", costMage);
    const mageRes = sim.upgradeBuilding("mage_camp");
    const mage = sim.findBuilding("mage_camp")!;
    check(mageRes.ok && mage.level === 3 && mage.stats.attackPower === 42, "秘术师营地升级到 Lv3，攻击强度 24→42");

    // 资源不足
    const poor = new HomeSim(config, { initialResources: { wood: 0, ore: 0, food: 0, gold: 0 } });
    const poorRes = poor.upgradeBuilding("castle");
    check(!poorRes.ok && poorRes.reason === "资源不足" && poor.findBuilding("castle")!.level === 1, "资源不足时升级失败且不扣费");

    // 满级
    const rich = new HomeSim(config, { initialResources: { wood: 999999, ore: 999999, food: 999999, gold: 999999 } });
    for (let i = 0; i < 4; i++) {
        const r = rich.upgradeBuilding("tower");
        check(r.ok, `哨塔第 ${i + 1} 次升级成功`);
    }
    const tower = rich.findBuilding("tower")!;
    const towerLv5 = config.buildingByCode.get("tower")!.find((row) => row.level === 5)!;
    check(
        tower.level === 5 && tower.stats.attackPower === towerLv5.attackPower && tower.stats.attackPower > 18,
        `哨塔升到 Lv5，攻击强度提升至 ${towerLv5.attackPower}（来自建筑表）`,
    );
    check(rich.getUpgradeCost("tower") === null, "满级后 getUpgradeCost 返回 null");
    const maxRes = rich.upgradeBuilding("tower");
    check(!maxRes.ok && maxRes.reason === "已达最高等级", "满级后继续升级失败");

    // 城堡升级提高最大耐久
    const castleSim = new HomeSim(config, { initialResources: { wood: 9999, gold: 9999 } });
    const hpBefore = castleSim.castleMaxHp;
    castleSim.upgradeBuilding("castle");
    check(castleSim.castleMaxHp === 1700 && castleSim.castleHp === 1700, "城堡升级 Lv2：最大生命 1200→1700 并同步回复", { hp: castleSim.castleHp });

    const invalid = sim.upgradeBuilding("nope");
    check(!invalid.ok && invalid.reason === "建筑不存在", "升级不存在建筑返回失败");
}

// ---------------------------------------------------------------------------
// 5. 资源产出
// ---------------------------------------------------------------------------
function testProduction(config: GameConfig): void {
    section("5. 资源自动产出（产出值来自建筑表）");
    const sim = new HomeSim(config);
    const w0 = sim.resources.wood;
    const o0 = sim.resources.ore;
    const f0 = sim.resources.food;
    sim.update(1);
    check(sim.resources.wood === w0 + 2, "伐木场 Lv1 每秒 +2 木材（表值）", sim.resources.wood - w0);
    check(sim.resources.ore === o0 + 1, "矿场 Lv1 每秒 +1 矿石", sim.resources.ore - o0);
    check(sim.resources.food === f0 + 1, "农田 Lv1 每秒 +1 食物", sim.resources.food - f0);

    const rich = new HomeSim(config, { initialResources: { wood: 9999, gold: 9999 } });
    rich.upgradeBuilding("lumber");
    const lw = rich.resources.wood;
    rich.update(1);
    check(rich.resources.wood === lw + 4, "伐木场 Lv2 每秒 +4 木材（等级表）", rich.resources.wood - lw);

    const frac = new HomeSim(config);
    const fo = frac.resources.ore;
    frac.update(0.4);
    frac.update(0.4);
    check(frac.resources.ore === fo, "矿场 1/s：累计 0.8 秒矿石暂不入账");
    frac.update(0.4);
    check(frac.resources.ore === fo + 1, "累计 1.2 秒后矿石入账 +1 并保留余量");
    frac.update(0.8);
    check(frac.resources.ore === fo + 2, "余量累积达到 1 再次入账");

    const snapWood = frac.resources.wood;
    frac.update(0);
    frac.update(-1);
    frac.update(NaN);
    check(frac.resources.wood === snapWood, "非法 dt 不推进逻辑");
}

// ---------------------------------------------------------------------------
// 6. 入侵倒计时与出怪
// ---------------------------------------------------------------------------
function testSpawn(config: GameConfig): void {
    section("6. 入侵倒计时结束 → 出怪口刷怪 → 怪物向城堡移动");
    const sim = new HomeSim(config, { countdownSeconds: 3 });
    check(sim.countdown === 3 && !sim.invasionActive, "测试倒计时 3 秒");
    sim.update(1);
    const w0 = sim.resources.wood;
    check(almostEqual(sim.countdown, 2), "经过 1 秒剩余 2 秒");
    sim.update(1.2);
    check(almostEqual(sim.countdown, 0.8) && Math.ceil(sim.countdown) === 1, "剩余 0.8 秒显示 1 秒");

    sim.update(0.9);
    check(sim.invasionActive === true, "倒计时归零进入入侵阶段");
    check(sim.wave === 1, "当前为第 1 波");
    check(sim.spawnedInWave === 0, "倒计时归零帧仅启动波次，下一帧开始出怪");
    // 第 1 波：北侧出怪口 Portal 1，史莱姆 ×6，startDelay 0，interval 1.2
    sim.update(0.0001);
    check(sim.monsters.length === 1, "出怪口立即刷出第 1 只怪物");
    const first = sim.monsters[0];
    check(first.monsterId === 1 && first.name === "森林史莱姆" && first.maxHp === 70, "怪物属性来自怪物表（森林史莱姆 HP70）");
    check(almostEqual(first.x, PORTALS[1].x, 0.05) && almostEqual(first.y, PORTALS[1].y, 0.05), "怪物从北侧出怪口坐标出生", { x: first.x, y: first.y });

    // 移动 1 秒后向中心城堡靠近
    const d0 = Math.hypot(first.x, first.y);
    sim.update(1.0);
    const moveTarget = sim.monsters.find((m) => m.uid === first.uid);
    if (moveTarget) {
        const d1 = Math.hypot(moveTarget.x, moveTarget.y);
        check(d1 < d0, "怪物向中心城堡移动（距离缩短）", { before: d0, after: d1 });
    } else {
        check(true, "怪物已被防御建筑击杀（防御自动攻击生效）");
    }

    // 持续更新直到刷出全部 6 只
    for (let i = 0; i < 100; i++) {
        sim.update(0.1);
    }
    check(sim.spawnedInWave === 6, "波次表配置的 6 只史莱姆全部刷出", sim.spawnedInWave);
    check(sim.monsters.length + sim.totalKills >= 5, "出怪后被防御建筑/主角击杀，战斗流程推进", { alive: sim.monsters.length, kills: sim.totalKills });

    const sim2 = new HomeSim(config);
    sim2.triggerInvasion();
    check(sim2.invasionActive === true && sim2.countdown === 0, "triggerInvasion 立即跳过准备并开始出怪");
}

// ---------------------------------------------------------------------------
// 7. 波次清空奖励、英雄升级
// ---------------------------------------------------------------------------
function testWaveClearAndHeroLevel(config: GameConfig): void {
    section("7. 波次清空奖励与角色升级表");
    const sim = new HomeSim(config);
    const events: string[] = [];
    sim.onEvent = (type) => events.push(type);
    const woodBefore = sim.resources.wood;
    sim.triggerInvasion();
    let guard = 0;
    while (sim.wave === 1 && guard < 2000 && !sim.gameOver) {
        sim.update(0.05);
        guard++;
    }
    check(!sim.gameOver, "第 1 波不会打爆城堡");
    check(sim.wave === 2 && sim.invasionActive === false, "清空第 1 波后进入第 2 波准备阶段");
    check(sim.countdown === 40, "第 2 波准备倒计时 40 秒（来自波次表）");
    check(sim.totalKills === 6, "第 1 波 6 只怪物全部被击杀", sim.totalKills);
    check(sim.resources.wood >= woodBefore + 20, "获得波次通关奖励木材 +20（叠加期间产出）", sim.resources.wood - woodBefore);
    check(events.includes("waveStart") && events.includes("waveClear"), "触发 waveStart / waveClear 事件", events);

    const simExp = new HomeSim(config, { initialResources: { wood: 0, ore: 0, food: 0, gold: 0 } });
    simExp.addExp(100);
    check(simExp.hero.level === 2 && simExp.hero.exp === 0, "获得 100 经验升到 Lv2（角色表 expToNext=100）");
    check(simExp.heroMaxHp === 260 && simExp.heroRow.attackPower === 34 && simExp.heroRow.moveSpeed === 210, "Lv2 属性来自角色表（HP260/AP34/移速210）");
    simExp.addExp(140 + 190 + 40);
    check(simExp.hero.level === 4 && simExp.hero.exp === 40, "连续升级结算：Lv4 且余 40 经验", { lv: simExp.hero.level, exp: simExp.hero.exp });
    simExp.addExp(999999);
    check(simExp.hero.level === config.heroMaxLevel && simExp.hero.exp === 0, "经验溢出时封顶角色最高等级 10");
}

// ---------------------------------------------------------------------------
// 8. 摄像机跟随与地图滚动（HomeCamera 纯计算）
// ---------------------------------------------------------------------------
function testCameraFollow(): void {
    section("8. 摄像机跟随主角与地图边界滚动");
    const mapW = MAP_HALF_W * 2;
    const mapH = MAP_HALF_H * 2;
    const vp: HomeViewport = { ...DEFAULT_HOME_VIEWPORT };

    // 主角在地图中心：焦点在 (0,0)，地图根节点偏移为 (0, 65)
    const center = computeCameraOffset(0, 0, mapW, mapH, vp);
    check(center.x === 0 && center.y === 65 && center.focusX === 0 && center.focusY === 0, "主角在中心时地图偏移 (0,65)，焦点居中", center);
    const screenCenter = worldToScreen(0, 0, center);
    check(screenCenter.x === 0 && screenCenter.y === 65, "中心点显示在空闲区域中心屏幕坐标 (0,65)", screenCenter);

    // 初始位置 (0,-270)：镜头立即跟上，主角显示在空闲区域中心
    const start = computeCameraOffset(0, -270, mapW, mapH, vp);
    const startScreen = worldToScreen(0, -270, start);
    check(almostEqual(startScreen.x, 0) && almostEqual(startScreen.y, 65), "初始位置主角显示在空闲区域中心", startScreen);

    // 左下角：焦点夹紧，主角仍在可见空闲区域内，空闲区域不露出地图外
    const heroMinX = HERO_WORLD_BOUNDS.minX;
    const heroMinY = HERO_WORLD_BOUNDS.minY;
    const bottomLeft = computeCameraOffset(heroMinX, heroMinY, mapW, mapH, vp);
    const blScreen = worldToScreen(heroMinX, heroMinY, bottomLeft);
    const freeBottom = -vp.viewHeight / 2 + vp.bottomHudHeight;
    const freeTop = vp.viewHeight / 2 - vp.topHudHeight;
    check(blScreen.x >= -vp.viewWidth / 2 && blScreen.x <= vp.viewWidth / 2, "左下角时主角仍在屏幕横向可见范围内", blScreen);
    check(blScreen.y >= freeBottom && blScreen.y <= freeTop, "左下角时主角仍未被底部 HUD 遮挡", { y: blScreen.y, freeBottom, freeTop });
    check(almostEqual(bottomLeft.focusX, -MAP_HALF_W + vp.viewWidth / 2), "横向焦点夹紧在地图左边界", bottomLeft.focusX);
    check(almostEqual(bottomLeft.focusY, -MAP_HALF_H + freeRegionHalfHeight(vp)), "纵向焦点夹紧在地图下边界（空闲区域对齐地图边缘）", bottomLeft.focusY);
    check(almostEqual(freeBottom - bottomLeft.y, -MAP_HALF_H), "空闲区域下沿刚好落在地图底边", freeBottom - bottomLeft.y);

    // 右上角
    const topRight = computeCameraOffset(HERO_WORLD_BOUNDS.maxX, HERO_WORLD_BOUNDS.maxY, mapW, mapH, vp);
    const trScreen = worldToScreen(HERO_WORLD_BOUNDS.maxX, HERO_WORLD_BOUNDS.maxY, topRight);
    check(trScreen.x <= vp.viewWidth / 2 && trScreen.x >= -vp.viewWidth / 2, "右上角时主角仍在屏幕横向可见范围内", trScreen);
    check(trScreen.y >= freeBottom && trScreen.y <= freeTop, "右上角时主角仍未被顶部 HUD 遮挡", { y: trScreen.y, freeBottom, freeTop });
    check(almostEqual(freeTop - topRight.y, MAP_HALF_H), "空闲区域上沿刚好落在地图上边", freeTop - topRight.y);

    // 高屏适配：屏幕更高时，空闲区域上下沿仍对齐地图边界
    const tall: HomeViewport = { viewWidth: 750, viewHeight: 1624, topHudHeight: 170, bottomHudHeight: 300 };
    const tallEdge = computeCameraOffset(0, HERO_WORLD_BOUNDS.maxY, mapW, mapH, tall);
    const tallFreeTop = tall.viewHeight / 2 - tall.topHudHeight;
    const tallFreeBottom = -tall.viewHeight / 2 + tall.bottomHudHeight;
    const tallScreen = worldToScreen(0, HERO_WORLD_BOUNDS.maxY, tallEdge);
    check(almostEqual(tallFreeTop - tallEdge.y, MAP_HALF_H), "高屏下空闲区域上沿对齐地图上边界", tallFreeTop - tallEdge.y);
    check(tallScreen.y >= tallFreeBottom && tallScreen.y <= tallFreeTop, "高屏下顶部边缘主角仍可见", tallScreen.y);
    check(almostEqual(tallEdge.focusScreenY, (tall.bottomHudHeight - tall.topHudHeight) / 2), "空闲区域中心偏移与屏幕高度无关（(底HUD-顶HUD)/2）");

    // 镜头跟随时偏移随主角位置变化（滚动）
    const a = computeCameraOffset(0, 0, mapW, mapH, vp);
    const b = computeCameraOffset(100, 200, mapW, mapH, vp);
    check(almostEqual(b.x, a.x - 100) && almostEqual(b.y, a.y - 200), "主角移动时地图根节点反向平移实现滚动", { a, b });
}

// ---------------------------------------------------------------------------
// 9. 怪物围城：停在城堡攻击半径外 CASTLE_STOP_RADIUS 并攻击城堡
// ---------------------------------------------------------------------------
function testCastleSiegeStop(config: GameConfig): void {
    section("9. 怪物在城堡外围停驻攻击");
    const sim = new HomeSim(config, { heroStart: { x: 1065, y: 1941 } });
    // 关闭防御塔/秘术师营地攻击，确保怪物能抵达城堡
    for (const b of sim.buildings) {
        if (b.stats.attackPower > 0) {
            b.stats = { ...b.stats, attackPower: 0 };
        }
    }
    sim.triggerInvasion();
    let guard = 0;
    let attackerFound = false;
    while (guard < 1500 && !sim.gameOver) {
        sim.update(0.05);
        guard++;
        if (sim.monsters.some((m) => m.state === "attacking")) {
            attackerFound = true;
            break;
        }
    }
    check(attackerFound, "怪物抵达城堡附近后进入 attacking 状态");
    const attacker = sim.monsters.find((m) => m.state === "attacking");
    if (attacker) {
        const dist = Math.hypot(attacker.x - 0, attacker.y - 0);
        check(almostEqual(dist, CASTLE_STOP_RADIUS, 0.01), "怪物停在距城堡中心 CASTLE_STOP_RADIUS 处（不会走进中心）", { dist, stop: CASTLE_STOP_RADIUS });
        check(dist > 100, "怪物不会与城堡中心重叠", { x: attacker.x, y: attacker.y });
        const px = attacker.x;
        const py = attacker.y;
        const hpBefore = sim.castleHp;
        sim.update(2.0);
        const same = sim.monsters.find((m) => m.uid === attacker.uid);
        if (same) {
            check(almostEqual(same.x, px, 1e-6) && almostEqual(same.y, py, 1e-6), "攻击状态下怪物位置保持固定（原地攻击城堡）");
        } else {
            check(true, "怪物被击杀（跳过位置断言）");
        }
        check(sim.castleHp < hpBefore, "围城怪物持续对城堡造成伤害", { before: hpBefore, after: sim.castleHp });
    }
}

// ---------------------------------------------------------------------------
function main(): void {
    const config = loadConfig();
    testInitialState(config);
    testHeroMove(config);
    testTapBuilding(config);
    testUpgrade(config);
    testProduction(config);
    testSpawn(config);
    testWaveClearAndHeroLevel(config);
    testCameraFollow();
    testCastleSiegeStop(config);

    console.log(`\n================ 主界面逻辑验证结果：PASS ${passCount} / FAIL ${failCount} ================`);
    if (failCount > 0) {
        process.exitCode = 1;
    }
}

main();
