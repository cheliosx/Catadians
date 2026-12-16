import { _decorator, Canvas, director, EventTouch, instantiate, Label, Node, Prefab, resources, Sprite, sp, UITransform, Vec3, view } from "cc";
import { BUILDING_LAYOUT, buildGameConfigFromExcel, MAP_HEIGHT, MAP_WIDTH } from "../game/home/GameConfig";
import { formatCost, HomeSim, SimEventType } from "../game/home/HomeSim";
import { _G } from "../global/G";
import { RFunctionId, _R } from "../global/R";
import { BuildingPanelView } from "./home/BuildingPanelView";
import { CameraFollow } from "./home/CameraFollow";
import { HomeHudView } from "./home/HomeHudView";
import { JoystickView } from "./home/JoystickView";
import { MonsterView } from "./home/MonsterView";
import { ViewObject } from "./ViewObject";

const { ccclass, property } = _decorator;

// ---------------------------------------------------------------------------
// 预制体路径（相对 assets/resources，不带扩展名）
// ---------------------------------------------------------------------------
const PREFAB_MAP = "view/home/home_map";
const PREFAB_HUD = "view/home/home_hud";
const PREFAB_JOYSTICK = "view/home/home_joystick";
const PREFAB_PANEL = "view/home/home_building_panel";
const PREFAB_MONSTER = "view/home/home_monster";

/** 顶部 / 底部 HUD 高度（与 CameraFollow 属性、HUD 贴图尺寸一致） */
const TOP_HUD_HEIGHT = 170;
const BOTTOM_HUD_HEIGHT = 300;
/** 摇杆在底部 HUD 内的位置 */
const JOYSTICK_X = -258;
const JOYSTICK_Y = -4;

/** 英雄 Spine 资源（C1779）与显示缩放 */
const HERO_SPINE_SCALE = 0.85;
/** 怪物表 id → C1779 Spine 资源目录（assets/resources 下）与显示缩放 */
const MONSTER_SPINE: Array<[number, { path: string; scale: number }]> = [
    [1, { path: "spine/monster/4001", scale: 0.7 }],
    [2, { path: "spine/monster/Goblin_Raider", scale: 0.7 }],
    [3, { path: "spine/monster/Goblin_Archer", scale: 0.7 }],
    [4, { path: "spine/monster/Hobgoblin", scale: 0.8 }],
    [5, { path: "spine/monster/Miniboss_Barduk", scale: 1.0 }],
];

interface BuildingNodeEntry {
    node: Node;
    levelLabel: Label | null;
    ring: Node | null;
}

interface MonsterNodeEntry {
    node: Node;
    view: MonsterView | null;
    facing: number;
}

/**
 * 主界面（功能模块 101，单例）——预制体驱动的 View 层：
 * - home_view.prefab 仅提供 Backdrop / MapLayer / HudLayer / PanelLayer 容器与 HomeView 组件；
 * - home_map.prefab：2250×4002 地图、四个出怪口 Portal_1..4、7 座建筑（含选中环与等级牌）、主角、怪物容器，根节点挂 CameraFollow 实现镜头跟随滚动；
 * - home_hud.prefab：顶部资源/波次/头像与底部倒计时/战斗按钮/提示（HomeHudView）；
 * - home_joystick.prefab：虚拟摇杆（JoystickView），驱动 HomeSim.setMoveInput；
 * - home_building_panel.prefab：点击建筑弹出的信息/升级面板（BuildingPanelView）；
 * - home_monster.prefab：怪物表现（MonsterView，按波次表从出怪口刷出并向中心城堡移动）。
 * 纯逻辑全部由 HomeSim 驱动，本类只负责将模拟状态同步到预制体节点。
 */
@ccclass("HomeView")
export class HomeView extends ViewObject {
    @property(Node)
    public mapLayer: Node = null;

    @property(Node)
    public hudLayer: Node = null;

    @property(Node)
    public panelLayer: Node = null;

    private _sim: HomeSim | null = null;
    private _camera: CameraFollow | null = null;
    private _hud: HomeHudView | null = null;
    private _joystick: JoystickView | null = null;
    private _panel: BuildingPanelView | null = null;

    private _mapNode: Node | null = null;
    private _heroNode: Node | null = null;
    private _monstersRoot: Node | null = null;
    private _castleHpFill: Sprite | null = null;
    private _monsterPrefab: Prefab | null = null;
    private _heroSkeleton: sp.Skeleton | null = null;
    private _heroAnim = "";
    private _monsterSpines: Map<number, sp.SkeletonData> = new Map();
    private _buildingNodes: Map<string, BuildingNodeEntry> = new Map();
    private _monsterViews: Map<number, MonsterNodeEntry> = new Map();

    private _viewWidth = 750;
    private _viewHeight = 1334;
    private _nickname = "村长";
    private _elapsed = 0;
    private _lastHudRevision = -1;
    private _ready = false;
    private _initializing = false;

    protected onLoad(): void {
        this.applyViewport();
        void this.setup();
    }

    protected onDestroy(): void {
        if (this._sim) {
            this._sim.onEvent = null;
        }
    }

    public getViewName(): string {
        return "home_view";
    }

    // -----------------------------------------------------------------------
    // 初始化
    // -----------------------------------------------------------------------
    private applyViewport(): void {
        const scene = director.getScene();
        const canvasNode = scene ? scene.getComponentInChildren(Canvas)?.node : null;
        const canvasUi = canvasNode ? canvasNode.getComponent(UITransform) : null;
        const visible = view.getVisibleSize();
        const width = canvasUi && canvasUi.width > 0 ? canvasUi.width : (visible.width > 0 ? visible.width : 750);
        const height = Math.max(1334, canvasUi && canvasUi.height > 0 ? canvasUi.height : (visible.height > 0 ? visible.height : 1334));
        this._viewWidth = width;
        this._viewHeight = height;

        const rootUi = this.node.getComponent(UITransform);
        if (rootUi) {
            rootUi.setContentSize(width, height);
        }
        const backdrop = this.node.getChildByName("Backdrop");
        if (backdrop) {
            const bUi = backdrop.getComponent(UITransform);
            if (bUi) {
                bUi.setContentSize(width, height);
            }
        }
    }

    private ensureLayer(layer: Node | null, name: string): Node {
        if (layer && layer.isValid) {
            return layer;
        }
        const node = new Node(name);
        node.layer = this.node.layer;
        const ui = node.addComponent(UITransform);
        ui.setContentSize(this._viewWidth, this._viewHeight);
        node.parent = this.node;
        return node;
    }

    private async setup(): Promise<void> {
        if (this._initializing) {
            return;
        }
        this._initializing = true;
        try {
            this._nickname = _G.userData && _G.userData.nickname ? _G.userData.nickname : "村长";
            const mapLayer = this.ensureLayer(this.mapLayer, "MapLayer");
            const hudLayer = this.ensureLayer(this.hudLayer, "HudLayer");
            const panelLayer = this.ensureLayer(this.panelLayer, "PanelLayer");

            const [mapNode, hudNode, panelNode, joystickPrefab, monsterPrefab] = await Promise.all([
                _R.instantiatePrefab(PREFAB_MAP, mapLayer),
                _R.instantiatePrefab(PREFAB_HUD, hudLayer),
                _R.instantiatePrefab(PREFAB_PANEL, panelLayer),
                _R.loadPrefab(PREFAB_JOYSTICK),
                _R.loadPrefab(PREFAB_MONSTER),
                this.loadMonsterSpines(),
            ]);
            if (!this.node || !this.node.isValid) {
                return;
            }
            if (!mapNode || !hudNode) {
                console.error("[HomeView] 核心预制体加载失败: home_map / home_hud");
                return;
            }
            this._mapNode = mapNode;
            this._monsterPrefab = monsterPrefab || null;
            if (!monsterPrefab) {
                console.warn("[HomeView] 怪物预制体加载失败: " + PREFAB_MONSTER);
            }

            // 地图镜头跟随 + 建筑/主角/怪物节点绑定
            this._camera = mapNode.getComponent(CameraFollow);
            if (this._camera) {
                this._camera.setViewport(this._viewWidth, this._viewHeight);
            } else {
                console.warn("[HomeView] home_map 根节点缺少 CameraFollow 组件");
            }
            this.bindMapNodes(mapNode);
            mapNode.on(Node.EventType.TOUCH_END, this.onMapTouch, this);

            // HUD + 摇杆
            this._hud = hudNode.getComponent(HomeHudView);
            if (this._hud) {
                this._hud.fit(this._viewWidth, this._viewHeight);
                this._hud.onBattleClick = () => this.openFightView();
                if (joystickPrefab && this._hud.bottomNode) {
                    const joyNode = instantiate(joystickPrefab);
                    joyNode.parent = this._hud.bottomNode;
                    joyNode.setPosition(JOYSTICK_X, JOYSTICK_Y, 0);
                    this._joystick = joyNode.getComponent(JoystickView);
                    if (!this._joystick) {
                        console.warn("[HomeView] home_joystick 缺少 JoystickView 组件");
                    }
                }
            } else if (hudNode) {
                console.warn("[HomeView] home_hud 缺少 HomeHudView 组件");
            }

            // 建筑信息面板
            if (panelNode) {
                this._panel = panelNode.getComponent(BuildingPanelView);
                if (this._panel) {
                    this._panel.onUpgrade = () => this.onUpgradeClick();
                    this._panel.onClose = () => this.onPanelClose();
                    this._panel.node.active = false;
                } else {
                    console.warn("[HomeView] home_building_panel 缺少 BuildingPanelView 组件");
                }
            }

            // 纯逻辑层（表驱动）
            const config = buildGameConfigFromExcel(_G.excel);
            const sim = new HomeSim(config);
            this._sim = sim;
            sim.onEvent = (type, data) => this.handleSimEvent(type, data);

            this._lastHudRevision = -1;
            this._ready = true;
            if (this._camera) {
                this._camera.snapTo(sim.hero.x, sim.hero.y);
            }
            if (this._heroSkeleton) {
                this._heroSkeleton.setSkin("skin_default");
            }
            this.playHeroAnim("idle");
            this.syncHero();
            this.syncMonsters();
            this.refreshAll();
            console.log(
                `[HomeView] 主界面就绪: 玩家=${this._nickname} 地图=${MAP_WIDTH}x${MAP_HEIGHT} 建筑=${sim.buildings.length} 波次=${sim.wave}/${sim.waveMax} 倒计时=${Math.ceil(sim.countdown)}s`,
            );
        } finally {
            this._initializing = false;
        }
    }

    private bindMapNodes(mapNode: Node): void {
        this._buildingNodes.clear();
        const buildingsRoot = mapNode.getChildByName("Buildings");
        if (buildingsRoot) {
            for (const layout of BUILDING_LAYOUT) {
                const node = buildingsRoot.getChildByName(`Building_${layout.code}`);
                if (!node) {
                    console.warn(`[HomeView] home_map 缺少建筑节点: Building_${layout.code}`);
                    continue;
                }
                const badge = node.getChildByName("LevelBadge");
                const levelLabel = badge
                    ? (badge.getChildByName("LevelLabel")?.getComponent(Label) || badge.getComponentInChildren(Label))
                    : node.getComponentInChildren(Label);
                const ring = node.getChildByName("SelectRing");
                if (ring) {
                    ring.active = false;
                }
                this._buildingNodes.set(layout.code, {
                    node,
                    levelLabel: levelLabel || null,
                    ring: ring || null,
                });
            }
        } else {
            console.warn("[HomeView] home_map 缺少 Buildings 容器");
        }
        this._heroNode = mapNode.getChildByName("Hero");
        if (!this._heroNode) {
            console.warn("[HomeView] home_map 缺少 Hero 节点");
        }
        this._heroSkeleton = this._heroNode ? this._heroNode.getComponentInChildren(sp.Skeleton) : null;
        if (!this._heroSkeleton) {
            console.warn("[HomeView] home_map Hero 缺少 sp.Skeleton 组件");
        }
        this._heroAnim = "";
        this._monstersRoot = mapNode.getChildByName("Monsters");
        const hpBar = mapNode.getChildByName("CastleHpBar");
        this._castleHpFill = hpBar && hpBar.getChildByName("Fill")
            ? hpBar.getChildByName("Fill")!.getComponent(Sprite)
            : null;
    }

    private loadMonsterSpines(): Promise<void> {
        const tasks: Promise<void>[] = [];
        for (const [id, art] of MONSTER_SPINE) {
            tasks.push(new Promise<void>((resolve) => {
                resources.load(art.path, sp.SkeletonData, (err: Error | null, data: sp.SkeletonData | null) => {
                    if (err || !data) {
                        console.warn(`[HomeView] 加载怪物 Spine 失败: ${art.path}`, err);
                        resolve();
                        return;
                    }
                    this._monsterSpines.set(id, data);
                    resolve();
                });
            }));
        }
        return Promise.all(tasks).then(() => undefined);
    }

    // -----------------------------------------------------------------------
    // 每帧同步
    // -----------------------------------------------------------------------
    protected update(dt: number): void {
        // 防止浏览器切后台/预览恢复时的超大帧间隔导致模拟跳帧
        const step = dt > 0.1 ? 0.1 : dt > 0 ? dt : 0;
        this._elapsed += step;
        const sim = this._sim;
        if (!sim || !this._ready) {
            return;
        }
        const joystick = this._joystick;
        sim.setMoveInput(joystick ? joystick.dirX : 0, joystick ? joystick.dirY : 0);
        sim.update(step);
        this.syncHero();
        if (this._camera) {
            this._camera.follow(sim.hero.x, sim.hero.y, step);
        }
        this.syncMonsters();
        if (this._lastHudRevision !== sim.hudRevision) {
            this.refreshAll();
        }
    }

    private syncHero(): void {
        const sim = this._sim;
        const heroNode = this._heroNode;
        if (!sim || !heroNode) {
            return;
        }
        const hero = sim.hero;
        heroNode.setPosition(hero.x, hero.y, 0);
        heroNode.setScale(hero.facing * HERO_SPINE_SCALE, HERO_SPINE_SCALE, 1);
        this.playHeroAnim(hero.moving ? "run" : "idle");
    }

    private playHeroAnim(name: string): void {
        if (!this._heroSkeleton || this._heroAnim === name) {
            return;
        }
        this._heroAnim = name;
        this._heroSkeleton.setAnimation(0, name, true);
    }

    private syncMonsters(): void {
        const sim = this._sim;
        const root = this._monstersRoot;
        if (!sim || !root) {
            return;
        }
        const alive = new Set<number>();
        for (const m of sim.monsters) {
            if (m.hp <= 0) {
                continue;
            }
            alive.add(m.uid);
            let entry = this._monsterViews.get(m.uid);
            if (!entry) {
                let node: Node | null = null;
                if (this._monsterPrefab) {
                    node = instantiate(this._monsterPrefab);
                    node.parent = root;
                }
                const view = node ? node.getComponent(MonsterView) : null;
                if (view) {
                    const art = MONSTER_SPINE.find(([mid]) => mid === m.monsterId);
                    view.init(this._monsterSpines.get(m.monsterId) || null, m.maxHp, art ? art[1].scale : 1);
                }
                entry = { node: node || new Node("MonsterPlaceholder"), view, facing: 1 };
                this._monsterViews.set(m.uid, entry);
            }
            if (entry.node && entry.node.parent) {
                entry.node.setPosition(m.x, m.y, 0);
            }
            if (entry.view) {
                entry.view.setHp(m.hp, m.maxHp);
                entry.view.setState(m.state === "moving");
                const facing = m.x > 0 ? -1 : 1;
                if (facing !== entry.facing) {
                    entry.facing = facing;
                    entry.view.setFacing(facing);
                }
            }
        }
        for (const [uid, entry] of this._monsterViews) {
            if (!alive.has(uid)) {
                if (entry.node && entry.node.isValid) {
                    entry.node.destroy();
                }
                this._monsterViews.delete(uid);
            }
        }
    }

    private refreshAll(): void {
        const sim = this._sim;
        if (!sim) {
            return;
        }
        this._lastHudRevision = sim.hudRevision;
        if (this._hud) {
            this._hud.refresh(sim, this._nickname);
        }
        this.refreshBuildings();
        if (this._castleHpFill && sim.castleMaxHp > 0) {
            this._castleHpFill.fillRange = Math.min(1, Math.max(0, sim.castleHp / sim.castleMaxHp));
        }
        if (this._panel && this._panel.buildingId) {
            this._panel.refresh(sim);
        }
    }

    private refreshBuildings(): void {
        const sim = this._sim;
        if (!sim) {
            return;
        }
        for (const building of sim.buildings) {
            const entry = this._buildingNodes.get(building.id);
            if (!entry) {
                continue;
            }
            if (entry.levelLabel) {
                entry.levelLabel.string = `Lv.${building.level}`;
            }
            if (entry.ring) {
                entry.ring.active = sim.selectedBuildingId === building.id;
            }
        }
    }

    // -----------------------------------------------------------------------
    // 交互：点击建筑 / 升级 / 战斗
    // -----------------------------------------------------------------------
    private onMapTouch(event: EventTouch): void {
        const sim = this._sim;
        const mapNode = this._mapNode;
        if (!sim || !mapNode) {
            return;
        }
        const ui = mapNode.getComponent(UITransform);
        if (!ui) {
            return;
        }
        const loc = event.getUILocation();
        const local = ui.convertToNodeSpaceAR(new Vec3(loc.x, loc.y, 0));
        const building = sim.findBuildingAt(local.x, local.y);
        if (building) {
            sim.selectBuilding(building.id);
            if (this._panel) {
                this._panel.showFor(sim, building.id);
            }
            console.log(`[HomeView] 点击建筑: ${building.name} Lv.${building.level} 世界坐标(${Math.round(local.x)}, ${Math.round(local.y)})`);
        } else {
            sim.selectBuilding(null);
            if (this._panel) {
                this._panel.hide();
            }
        }
        this.refreshAll();
    }

    private onPanelClose(): void {
        const sim = this._sim;
        if (sim) {
            sim.selectBuilding(null);
        }
        if (this._panel) {
            this._panel.hide();
        }
        this.refreshAll();
    }

    private onUpgradeClick(): void {
        const sim = this._sim;
        if (!sim) {
            return;
        }
        const building = sim.selectedBuilding;
        if (!building) {
            return;
        }
        const prevLevel = building.level;
        const result = sim.upgradeBuilding(building.id);
        if (result.ok) {
            console.log(`[HomeView] 升级成功: ${building.name} Lv.${prevLevel} → Lv.${building.level}，花费 ${formatCost(result.cost)}`);
            this.showTip(`升级成功：${building.name} Lv.${building.level}`);
        } else {
            let msg = result.reason || "升级失败";
            if (result.reason === "资源不足" && result.cost) {
                msg = `资源不足，需要 ${formatCost(result.cost)}`;
            }
            console.log(`[HomeView] 升级失败: ${building.name} ${msg}`);
            this.showTip(msg);
        }
        this.refreshAll();
    }

    private async openFightView(): Promise<void> {
        if (!this.viewManage) {
            return;
        }
        console.log("[HomeView] 点击战斗，打开战斗界面(102)");
        const view = await this.viewManage.showViewObject(RFunctionId.fight_view, true);
        if (view) {
            view.show(this);
        }
    }

    private showTip(text: string): void {
        if (this._hud) {
            this._hud.showTip(text);
        }
    }

    private handleSimEvent(type: SimEventType, data?: any): void {
        const sim = this._sim;
        if (!sim) {
            return;
        }
        switch (type) {
            case "waveStart":
                console.log(`[HomeView] 第 ${sim.wave} 波开始出怪: ${data && data.name ? data.name : ""}`);
                this.showTip(`第 ${sim.wave} 波怪物来袭！`);
                break;
            case "waveClear":
                console.log(`[HomeView] 第 ${sim.wave} 波已清空`);
                this.showTip("击退怪物，获得波次奖励");
                break;
            case "heroLevelUp":
                console.log(`[HomeView] 主角升级至 Lv.${data}`);
                this.showTip(`主角升级至 Lv.${data}`);
                break;
            case "victory":
                console.log("[HomeView] 守卫成功，全部波次已抵御");
                this.showTip("守卫成功！");
                break;
            case "castleDestroyed":
                console.log("[HomeView] 城堡被摧毁，游戏失败");
                this.showTip("城堡陷落…");
                break;
            default:
                break;
        }
    }
}
