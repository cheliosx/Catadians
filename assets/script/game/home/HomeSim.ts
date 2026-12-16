/**
 * 主界面 / 村庄经营与防守纯逻辑层（零 Cocos 依赖，可在 sim 仿真中直接运行）。
 *
 * 数据驱动：角色等级、建筑等级、怪物、出怪波次全部来自 GameConfig（Excel 表）。
 * 负责：
 * - 资源与自动产出；建筑选择与升级（费用/等级/属性来自建筑表）；
 * - 主角摇杆移动（setMoveInput）、边界限制、经验升级（属性来自角色表）；
 * - 波次倒计时 → 出怪口按波次表刷怪 → 怪物向中心城堡移动并攻击；
 * - 哨塔/秘术师营地/主角自动攻击怪物（魔兽风格护甲减伤、暴击、急速）；
 * - 波次清空奖励、下一波准备倒计时、城堡耐久与失败判定。
 */
import {
    armorReduction,
    BUILDING_ATTACK_RANGE,
    BUILDING_LAYOUT,
    BuildingLevelConfig,
    BuildingType,
    CASTLE_CENTER,
    CASTLE_STOP_RADIUS,
    CRIT_DAMAGE_MULTIPLIER,
    DEFENSE_ATTACK_INTERVAL,
    effectiveDamage,
    formatCost,
    GameConfig,
    heroAttackInterval,
    HERO_ATTACK_RANGE,
    heroMaxHp,
    MAP_HALF_H,
    MAP_HALF_W,
    MonsterConfig,
    PORTALS,
    RESOURCE_LABELS,
    RESOURCE_ORDER,
    ResourceCost,
    ResourceState,
    ResourceType,
    STARTING_RESOURCES,
    HERO_START,
    WaveConfig,
} from "./GameConfig";

export {
    RESOURCE_LABELS,
    RESOURCE_ORDER,
    formatCost,
    BUILDING_LAYOUT,
    PORTALS,
    MAP_HALF_W,
    MAP_HALF_H,
    CASTLE_CENTER,
};
export type { ResourceType, ResourceState, ResourceCost, BuildingType };

/** 主角可活动范围（地图内缩 60 像素） */
export const HERO_WORLD_BOUNDS = {
    minX: -MAP_HALF_W + 60,
    maxX: MAP_HALF_W - 60,
    minY: -MAP_HALF_H + 60,
    maxY: MAP_HALF_H - 60,
};

export interface BuildingState {
    id: string;
    code: BuildingType;
    name: string;
    desc: string;
    level: number;
    maxLevel: number;
    x: number;
    y: number;
    hitRadius: number;
    stats: BuildingLevelConfig;
}

export interface HeroState {
    x: number;
    y: number;
    level: number;
    exp: number;
    facing: number;
    moving: boolean;
}

export interface MonsterState {
    uid: number;
    monsterId: number;
    name: string;
    level: number;
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    attackPower: number;
    armor: number;
    moveSpeed: number;
    attackInterval: number;
    expReward: number;
    goldReward: number;
    state: "moving" | "attacking";
    attackCooldown: number;
}

export interface HomeSimOptions {
    initialResources?: Partial<ResourceState>;
    initialLevels?: Partial<Record<BuildingType, number>>;
    heroStart?: { x: number; y: number };
    /** 覆盖第一波准备倒计时（秒），测试用 */
    countdownSeconds?: number;
    /** 随机种子（暴击判定），保证可复现 */
    rngSeed?: number;
}

export interface UpgradeResult {
    ok: boolean;
    building?: BuildingState;
    cost?: ResourceCost;
    reason?: string;
}

interface SpawnTask {
    at: number;
    monsterId: number;
    portal: number;
}

export type SimEventType =
    | "waveStart"
    | "waveClear"
    | "victory"
    | "heroLevelUp"
    | "castleDestroyed"
    | "monsterKilled";

function clamp(v: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, v));
}

export class HomeSim {
    public readonly config: GameConfig;
    public readonly resources: ResourceState;
    public readonly hero: HeroState;
    public readonly buildings: BuildingState[] = [];

    public wave: number;
    public waveMax: number;
    public countdown: number;
    public invasionActive = false;
    public victory = false;
    public gameOver = false;
    public waveTime = 0;
    public spawnedInWave = 0;
    public totalKills = 0;
    public totalSpawned = 0;

    public castleHp: number;
    public castleMaxHp: number;

    public monsters: MonsterState[] = [];
    public selectedBuildingId: string | null = null;

    /** HUD 数据版本号：资源整数变化、选择、升级、波次、倒计时秒数、城堡耐久变化时自增 */
    public hudRevision = 0;
    public onEvent: ((type: SimEventType, data?: any) => void) | null = null;

    private _spawnQueue: SpawnTask[] = [];
    private _nextMonsterUid = 1;
    private _prodAcc: Partial<Record<ResourceType, number>> = {};
    private _buildingCooldowns: Map<string, number> = new Map();
    private _heroAttackCooldown = 0;
    private _moveInputX = 0;
    private _moveInputY = 0;
    private _rngState: number;

    constructor(config: GameConfig, options: HomeSimOptions = {}) {
        this.config = config;
        this._rngState = (options.rngSeed === undefined ? 20261216 : options.rngSeed) >>> 0 || 1;

        this.resources = { ...STARTING_RESOURCES };
        if (options.initialResources) {
            for (const key of RESOURCE_ORDER) {
                const value = options.initialResources[key];
                if (typeof value === "number" && isFinite(value)) {
                    this.resources[key] = Math.max(0, Math.floor(value));
                }
            }
        }

        for (const layout of BUILDING_LAYOUT) {
            const levels = config.buildingByCode.get(layout.code);
            if (!levels || levels.length === 0) {
                throw new Error(`HomeSim: 建筑表缺少 ${layout.code}`);
            }
            const wantedLevel = options.initialLevels && options.initialLevels[layout.code] !== undefined
                ? options.initialLevels[layout.code]
                : layout.level;
            const level = clamp(wantedLevel, levels[0].level, levels[levels.length - 1].level);
            const stats = levels.find((row) => row.level === level) || levels[0];
            const building: BuildingState = {
                id: layout.code,
                code: layout.code,
                name: stats.name,
                desc: stats.desc,
                level: stats.level,
                maxLevel: stats.maxLevel,
                x: layout.x,
                y: layout.y,
                hitRadius: stats.hitRadius,
                stats,
            };
            this.buildings.push(building);
            this._buildingCooldowns.set(building.id, 0);
        }

        const castle = this.findBuilding("castle");
        this.castleMaxHp = castle ? castle.stats.hp : 1000;
        this.castleHp = this.castleMaxHp;

        const start = options.heroStart || HERO_START;
        this.hero = {
            x: start.x,
            y: start.y,
            level: 1,
            exp: 0,
            facing: 1,
            moving: false,
        };

        this.waveMax = config.waveMax;
        this.wave = 1;
        const firstWave = config.waves.get(this.wave);
        const prep = options.countdownSeconds !== undefined
            ? options.countdownSeconds
            : (firstWave ? firstWave.prepTime : 60);
        this.countdown = Math.max(0, prep);
    }

    // -----------------------------------------------------------------------
    // 查询辅助
    // -----------------------------------------------------------------------
    public get selectedBuilding(): BuildingState | null {
        return this.selectedBuildingId ? this.findBuilding(this.selectedBuildingId) : null;
    }

    public findBuilding(id: string): BuildingState | undefined {
        for (const b of this.buildings) {
            if (b.id === id) {
                return b;
            }
        }
        return undefined;
    }

    public get heroRow() {
        const row = this.config.heroLevels.get(this.hero.level);
        if (!row) {
            throw new Error(`HomeSim: 角色表缺少等级 ${this.hero.level}`);
        }
        return row;
    }

    public get heroMaxHp(): number {
        return heroMaxHp(this.heroRow);
    }

    /** 当前等级升到下一级费用；满级返回 null */
    public getUpgradeCost(id: string): ResourceCost | null {
        const building = this.findBuilding(id);
        if (!building) {
            return null;
        }
        const levels = this.config.buildingByCode.get(building.code) || [];
        const next = levels.find((row) => row.level === building.level + 1);
        if (!next) {
            return null;
        }
        const cost: ResourceCost = {};
        if (next.costWood) cost.wood = next.costWood;
        if (next.costOre) cost.ore = next.costOre;
        if (next.costFood) cost.food = next.costFood;
        if (next.costGold) cost.gold = next.costGold;
        return cost;
    }

    public canAfford(cost: ResourceCost): boolean {
        for (const key of RESOURCE_ORDER) {
            const value = cost[key];
            if (value && this.resources[key] < value) {
                return false;
            }
        }
        return true;
    }

    public upgradeBuilding(id: string): UpgradeResult {
        const building = this.findBuilding(id);
        if (!building) {
            return { ok: false, reason: "建筑不存在" };
        }
        const levels = this.config.buildingByCode.get(building.code) || [];
        const next = levels.find((row) => row.level === building.level + 1);
        if (!next) {
            return { ok: false, building, reason: "已达最高等级" };
        }
        const cost = this.getUpgradeCost(id);
        if (!cost) {
            return { ok: false, building, reason: "已达最高等级" };
        }
        if (!this.canAfford(cost)) {
            return { ok: false, building, cost, reason: "资源不足" };
        }
        for (const key of RESOURCE_ORDER) {
            const value = cost[key];
            if (value) {
                this.resources[key] -= value;
            }
        }
        const oldHp = building.stats.hp;
        building.level = next.level;
        building.stats = next;
        building.maxLevel = next.maxLevel;
        building.desc = next.desc;
        building.hitRadius = next.hitRadius;
        if (building.code === "castle") {
            const delta = next.hp - oldHp;
            this.castleMaxHp = next.hp;
            this.castleHp = clamp(this.castleHp + Math.max(0, delta), 1, this.castleMaxHp);
        }
        this._buildingCooldowns.set(building.id, Math.min(this._buildingCooldowns.get(building.id) || 0, DEFENSE_ATTACK_INTERVAL));
        this.hudRevision++;
        return { ok: true, building, cost };
    }

    public selectBuilding(id: string | null): void {
        if (id !== null && !this.findBuilding(id)) {
            return;
        }
        if (this.selectedBuildingId === id) {
            return;
        }
        this.selectedBuildingId = id;
        this.hudRevision++;
    }

    public findBuildingAt(worldX: number, worldY: number): BuildingState | null {
        let best: BuildingState | null = null;
        let bestDist = Infinity;
        for (const b of this.buildings) {
            const dx = b.x - worldX;
            const dy = b.y - worldY;
            const dist = Math.sqrt(dx * dx + dy * dy);
            // 中心城堡使用完整命中半径，其余建筑略收窄以贴合像素图
            const radius = b.hitRadius;
            if (dist <= radius && dist < bestDist) {
                best = b;
                bestDist = dist;
            }
        }
        return best;
    }

    // -----------------------------------------------------------------------
    // 主角移动（摇杆输入）
    // -----------------------------------------------------------------------
    /** 设置摇杆方向（长度会被裁剪到 0..1） */
    public setMoveInput(x: number, y: number): void {
        if (!isFinite(x) || !isFinite(y)) {
            this._moveInputX = 0;
            this._moveInputY = 0;
            return;
        }
        const len = Math.sqrt(x * x + y * y);
        if (len > 1) {
            x /= len;
            y /= len;
        }
        this._moveInputX = x;
        this._moveInputY = y;
    }

    public stopHero(): void {
        this._moveInputX = 0;
        this._moveInputY = 0;
    }

    // -----------------------------------------------------------------------
    // 波次与控制
    // -----------------------------------------------------------------------
    /** 立即跳过准备时间，触发当前波次出怪 */
    public triggerInvasion(): void {
        if (this.victory || this.gameOver || this.invasionActive) {
            return;
        }
        this.countdown = 0;
        this.startWave();
    }

    /** 重置准备倒计时（测试/调试用） */
    public resetCountdown(seconds: number): void {
        if (this.invasionActive || this.victory) {
            return;
        }
        this.countdown = Math.max(0, seconds);
        this.hudRevision++;
    }

    private startWave(): void {
        const wave = this.config.waves.get(this.wave);
        if (!wave) {
            this.victory = true;
            this.invasionActive = false;
            this.emit("victory");
            return;
        }
        this.invasionActive = true;
        this.waveTime = 0;
        this.spawnedInWave = 0;
        this._spawnQueue = [];
        for (const group of wave.groups) {
            for (let i = 0; i < group.count; i++) {
                this._spawnQueue.push({
                    at: group.startDelay + i * group.interval,
                    monsterId: group.monster,
                    portal: group.portal,
                });
            }
        }
        this._spawnQueue.sort((a, b) => a.at - b.at);
        this.hudRevision++;
        this.emit("waveStart", wave);
    }

    private spawnMonster(task: SpawnTask): void {
        const cfg = this.config.monsters.get(task.monsterId);
        if (!cfg) {
            return;
        }
        const portal = PORTALS[task.portal] || PORTALS[1];
        const monster: MonsterState = {
            uid: this._nextMonsterUid++,
            monsterId: cfg.id,
            name: cfg.name,
            level: cfg.level,
            x: portal.x,
            y: portal.y,
            hp: cfg.hp,
            maxHp: cfg.hp,
            attackPower: cfg.attackPower,
            armor: cfg.armor,
            moveSpeed: cfg.moveSpeed,
            attackInterval: cfg.attackInterval,
            expReward: cfg.expReward,
            goldReward: cfg.goldReward,
            state: "moving",
            attackCooldown: 0,
        };
        this.monsters.push(monster);
        this.spawnedInWave++;
        this.totalSpawned++;
    }

    // -----------------------------------------------------------------------
    // 主更新
    // -----------------------------------------------------------------------
    public update(dt: number): void {
        if (!(dt > 0) || !isFinite(dt)) {
            return;
        }
        this.updateHeroMove(dt);
        this.updateProduction(dt);
        const wasInvasion = this.invasionActive;
        this.updateCountdown(dt);
        if (!wasInvasion && this.invasionActive) {
            // 本帧倒计时刚好归零：只启动波次，下一帧再开始刷怪/推进战斗
            return;
        }
        if (this.invasionActive && !this.gameOver) {
            this.waveTime += dt;
            this.updateSpawning();
            this.updateMonsters(dt);
            if (!this.gameOver) {
                this.updateDefenses(dt);
                this.updateHeroAttack(dt);
            }
            this.cleanupDeadMonsters();
            this.checkWaveClear();
        } else if (this.gameOver) {
            // 失败后仍清理场上怪物表现数据不再推进
        }
    }

    private updateHeroMove(dt: number): void {
        const hero = this.hero;
        const mag = Math.sqrt(this._moveInputX * this._moveInputX + this._moveInputY * this._moveInputY);
        hero.moving = mag > 0.05;
        if (!hero.moving) {
            return;
        }
        const speed = this.heroRow.moveSpeed;
        hero.x = clamp(hero.x + this._moveInputX * speed * dt, HERO_WORLD_BOUNDS.minX, HERO_WORLD_BOUNDS.maxX);
        hero.y = clamp(hero.y + this._moveInputY * speed * dt, HERO_WORLD_BOUNDS.minY, HERO_WORLD_BOUNDS.maxY);
        if (Math.abs(this._moveInputX) > 0.1) {
            hero.facing = this._moveInputX > 0 ? 1 : -1;
        }
    }

    private updateProduction(dt: number): void {
        for (const b of this.buildings) {
            const stats = b.stats;
            this.accumulateProduce("wood", stats.produceWood, dt);
            this.accumulateProduce("ore", stats.produceOre, dt);
            this.accumulateProduce("food", stats.produceFood, dt);
        }
    }

    private accumulateProduce(resource: ResourceType, ratePerSec: number, dt: number): void {
        if (!(ratePerSec > 0)) {
            return;
        }
        const total = (this._prodAcc[resource] || 0) + ratePerSec * dt;
        const whole = Math.floor(total + 1e-9);
        this._prodAcc[resource] = total - whole;
        if (whole > 0) {
            this.resources[resource] += whole;
            this.hudRevision++;
        }
    }

    private updateCountdown(dt: number): void {
        if (this.invasionActive || this.victory || this.gameOver) {
            return;
        }
        const before = Math.ceil(this.countdown);
        this.countdown = Math.max(0, this.countdown - dt);
        if (this.countdown <= 0) {
            this.countdown = 0;
            this.hudRevision++;
            this.startWave();
            return;
        }
        if (Math.ceil(this.countdown) !== before) {
            this.hudRevision++;
        }
    }

    private updateSpawning(): void {
        while (this._spawnQueue.length > 0 && this._spawnQueue[0].at <= this.waveTime) {
            const task = this._spawnQueue.shift()!;
            this.spawnMonster(task);
        }
    }

    private updateMonsters(dt: number): void {
        for (const m of this.monsters) {
            if (m.hp <= 0) {
                continue;
            }
            if (m.state === "moving") {
                const dx = CASTLE_CENTER.x - m.x;
                const dy = CASTLE_CENTER.y - m.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist <= CASTLE_STOP_RADIUS) {
                    m.state = "attacking";
                    m.attackCooldown = 0;
                } else {
                    const step = m.moveSpeed * dt;
                    if (step >= dist - CASTLE_STOP_RADIUS) {
                        // 停在距城堡中心 CASTLE_STOP_RADIUS 的位置（不能直接走进中心）
                        const ratio = CASTLE_STOP_RADIUS / dist;
                        m.x = CASTLE_CENTER.x - dx * ratio;
                        m.y = CASTLE_CENTER.y - dy * ratio;
                        m.state = "attacking";
                        m.attackCooldown = 0;
                    } else {
                        m.x += (dx / dist) * step;
                        m.y += (dy / dist) * step;
                    }
                }
            }
            if (m.state === "attacking") {
                m.attackCooldown -= dt;
                if (m.attackCooldown <= 0) {
                    m.attackCooldown += m.attackInterval;
                    const castle = this.findBuilding("castle");
                    const defense = castle ? castle.stats.defense : 0;
                    const dmg = effectiveDamage(m.attackPower, defense, m.level);
                    this.castleHp = Math.max(0, this.castleHp - dmg);
                    this.hudRevision++;
                    if (this.castleHp <= 0) {
                        this.gameOver = true;
                        this.invasionActive = false;
                        this.emit("castleDestroyed");
                        break;
                    }
                }
            }
        }
    }

    private findNearestMonster(x: number, y: number, range: number): MonsterState | null {
        let best: MonsterState | null = null;
        let bestDist = Infinity;
        for (const m of this.monsters) {
            if (m.hp <= 0) {
                continue;
            }
            const dx = m.x - x;
            const dy = m.y - y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist <= range && dist < bestDist) {
                best = m;
                bestDist = dist;
            }
        }
        return best;
    }

    private updateDefenses(dt: number): void {
        for (const b of this.buildings) {
            const stats = b.stats;
            const range = BUILDING_ATTACK_RANGE[b.code];
            if (!(stats.attackPower > 0) || !range) {
                continue;
            }
            let cd = (this._buildingCooldowns.get(b.id) || 0) - dt;
            if (cd <= 0) {
                const target = this.findNearestMonster(b.x, b.y, range);
                if (target) {
                    const dmg = effectiveDamage(stats.attackPower, target.armor, b.level);
                    this.damageMonster(target, dmg);
                    cd = DEFENSE_ATTACK_INTERVAL;
                } else {
                    cd = 0;
                }
            }
            this._buildingCooldowns.set(b.id, Math.max(0, cd));
        }
    }

    private updateHeroAttack(dt: number): void {
        this._heroAttackCooldown -= dt;
        if (this._heroAttackCooldown > 0) {
            return;
        }
        const hero = this.hero;
        const target = this.findNearestMonster(hero.x, hero.y, HERO_ATTACK_RANGE);
        if (!target) {
            this._heroAttackCooldown = 0;
            return;
        }
        const row = this.heroRow;
        let dmg = effectiveDamage(row.attackPower, target.armor, hero.level);
        if (this.nextRandom() < row.critRate / 100) {
            dmg *= CRIT_DAMAGE_MULTIPLIER;
        }
        this.damageMonster(target, dmg);
        this._heroAttackCooldown = heroAttackInterval(row);
    }

    private damageMonster(monster: MonsterState, damage: number): void {
        if (monster.hp <= 0) {
            return;
        }
        monster.hp = Math.max(0, monster.hp - damage);
        if (monster.hp <= 0) {
            this.totalKills++;
            this.resources.gold += monster.goldReward;
            this.hudRevision++;
            this.emit("monsterKilled", monster);
            this.addExp(monster.expReward);
        }
    }

    private cleanupDeadMonsters(): void {
        if (this.monsters.length === 0) {
            return;
        }
        let write = 0;
        for (let i = 0; i < this.monsters.length; i++) {
            if (this.monsters[i].hp > 0) {
                this.monsters[write++] = this.monsters[i];
            }
        }
        this.monsters.length = write;
    }

    private checkWaveClear(): void {
        if (!this.invasionActive || this.gameOver) {
            return;
        }
        if (this._spawnQueue.length > 0 || this.monsters.length > 0) {
            return;
        }
        const waveCfg: WaveConfig | undefined = this.config.waves.get(this.wave);
        if (waveCfg) {
            this.resources.wood += waveCfg.rewardWood;
            this.resources.ore += waveCfg.rewardOre;
            this.resources.food += waveCfg.rewardFood;
            this.resources.gold += waveCfg.rewardGold;
            this.addExp(waveCfg.rewardExp);
            this.emit("waveClear", waveCfg);
        }
        this.invasionActive = false;
        this.hudRevision++;
        if (this.wave >= this.waveMax) {
            this.victory = true;
            this.countdown = 0;
            this.emit("victory");
            return;
        }
        this.wave += 1;
        const nextWave = this.config.waves.get(this.wave);
        this.countdown = nextWave ? nextWave.prepTime : 45;
    }

    /** 英雄获得经验并结算升级（角色升级表） */
    public addExp(amount: number): void {
        if (!(amount > 0)) {
            return;
        }
        const hero = this.hero;
        hero.exp += Math.floor(amount);
        let leveled = false;
        while (hero.level < this.config.heroMaxLevel) {
            const row = this.config.heroLevels.get(hero.level);
            if (!row || hero.exp < row.expToNext) {
                break;
            }
            hero.exp -= row.expToNext;
            hero.level += 1;
            leveled = true;
        }
        if (hero.level >= this.config.heroMaxLevel) {
            hero.exp = 0;
        }
        if (leveled) {
            this.hudRevision++;
            this.emit("heroLevelUp", hero.level);
        }
    }

    private nextRandom(): number {
        // LCG，保证测试可复现
        this._rngState = (Math.imul(this._rngState, 1664525) + 1013904223) >>> 0;
        return this._rngState / 4294967296;
    }

    private emit(type: SimEventType, data?: any): void {
        if (this.onEvent) {
            this.onEvent(type, data);
        }
    }
}
