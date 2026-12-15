/**
 * 猫星人战斗逻辑层仿真验证（纯 Node，不依赖 Cocos）。
 *
 * 运行：
 *   tsc -p sim/tsconfig.json && node sim/dist/sim/verify.js
 */
import {
    AStarPathfinder,
    FSimulator,
    FStateId,
    FUnit,
    GridMap,
    GridMapElementType,
    RVOSimulator,
    SimEventType,
    UnitGroupId,
    Vec2,
} from "../assets/script/fight/core";
import type { GridMapData, SimEvent, UnitStats } from "../assets/script/fight/core";
import { Agent } from "../assets/script/fight/core/rvo/Agent";

declare const process: any;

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

/** 构造空碰撞地图（只有边界，没有多边形障碍） */
function emptyMap(width: number, height: number): GridMapData {
    return { size: { width, height }, collides: [], element: [] };
}

// ---------------------------------------------------------------------------
// 1. AStarPathfinder
// ---------------------------------------------------------------------------
function testAStar(): void {
    section("1. AStarPathfinder（规范化后行为）");

    const rows = 12;
    const cols = 12;
    const grid: number[][] = [];
    for (let r = 0; r < rows; r++) {
        const row: number[] = [];
        for (let c = 0; c < cols; c++) {
            // 第 6 列是墙，仅第 10 行留缺口
            row.push(c === 6 && r !== 10 ? 1 : 0);
        }
        grid.push(row);
    }

    const astar = new AStarPathfinder(grid);
    const path = astar.findPath([0, 0], [0, 11]);
    check(!!path, "有路：findPath 返回非空");
    if (path) {
        check(path[0][0] === 0 && path[0][1] === 0, "路径起点正确");
        check(path[path.length - 1][0] === 0 && path[path.length - 1][1] === 11, "路径终点正确");
        check(path.every(([r, c]) => grid[r][c] === 0), "路径不穿越障碍");
        // 必须从缺口（row=10）通过
        check(path.some(([r, c]) => c === 6 && r === 10), "路径经过唯一缺口 (10,6)");
    }

    const simplified = astar.findSimplifyPath([0, 0], [0, 11]);
    check(!!simplified && simplified.length >= 2, "简化路径有效");
    if (simplified) {
        const s = simplified[0];
        const e = simplified[simplified.length - 1];
        check(s[0] === 0 && s[1] === 0 && e[0] === 0 && e[1] === 11, "简化路径首尾正确");
        check(simplified.length <= path!.length, `简化路径不增长（${simplified.length} <= ${path!.length}）`);
    }

    // 全封死无路
    const blocked: number[][] = [];
    for (let r = 0; r < rows; r++) {
        const row: number[] = [];
        for (let c = 0; c < cols; c++) {
            row.push(c === 6 ? 1 : 0);
        }
        blocked.push(row);
    }
    const astarBlocked = new AStarPathfinder(blocked);
    check(astarBlocked.findPath([0, 0], [0, 11]) === null, "封死地图返回 null");

    // updateObstacle 生效
    astar.updateObstacle(10, 6, true);
    check(astar.findPath([0, 0], [0, 11]) === null, "updateObstacle 堵住缺口后无路");
    astar.updateObstacle(10, 6, false);
    check(!!astar.findPath([0, 0], [0, 11]), "updateObstacle 放开后恢复有路");
}

// ---------------------------------------------------------------------------
// 2. GridMap
// ---------------------------------------------------------------------------
function testGridMap(): void {
    section("2. GridMap（去 excel/Simulator 耦合后）");

    // 24x14 格，中心 (384,224)；中间一个 120x60 的矩形障碍
    const mapData: GridMapData = {
        size: { width: 24, height: 14 },
        collides: [
            [
                { x: -60, y: -30 },
                { x: 60, y: -30 },
                { x: 60, y: 30 },
                { x: -60, y: 30 },
            ],
        ],
        element: [
            // 出怪点（collisionArea 沿用旧工程语义：像素半径，禁建格数 = ceil(area/2)）
            { type: GridMapElementType.Spawn, x: -320, y: 160, collisionArea: [2, 2] },
            // 矿点
            { type: GridMapElementType.Mine, x: 0, y: 150 },
        ],
    };
    const map = new GridMap(mapData);

    // 坐标换算（24x14 格 → 中心 (384, 224)）
    const grid = map.screenToGrid(16, -16);
    check(grid.x === 12 && grid.y === 7, "screenToGrid(16,-16) == (12,7)", grid);
    const screen = map.gridToScreen(12, 7);
    check(screen.x === 16 && screen.y === -16, "gridToScreen(12,7) == (16,-16)", screen);

    // 障碍（矩形 x∈[-60,60], y∈[-30,30]）
    check(map.isInBuilding(0, 0) === true, "障碍中心 isInBuilding == true");
    check(map.isInBuilding(-150, 100) === false, "空地 isInBuilding == false");

    // 建筑放置
    check(map.canPlaceBuilding(-150, 100, 32, 32) === true, "空地 canPlaceBuilding == true");
    check(map.canPlaceBuilding(0, 0, 32, 32) === false, "障碍内 canPlaceBuilding == false");
    // 出怪点周围不可建造
    check(map.canPlaceBuilding(-320, 160, 32, 32) === false, "出怪点处 canPlaceBuilding == false");
    check(map.canPlaceBuilding(0, 150, 32, 32) === false, "矿点处 canPlaceBuilding == false");

    // 寻路
    const start = { x: -250, y: 100 };
    const end = { x: 250, y: 100 };
    const path = map.findPath(start, end, false);
    check(!!path && path.length > 0, "findPath 返回路径");
    if (path) {
        const last = path[path.length - 1];
        check(last.x === end.x && last.y === end.y, "路径终点等于目标点", last);
        check(path.every((p) => !map.isInBuilding(p.x, p.y)), "路径不经过障碍格");
    }

    // 缓存 + 同帧限流（getFrameIndex）
    let frame = 1;
    const map2 = new GridMap(mapData, { getFrameIndex: () => frame });
    const p1 = map2.findPath(start, end, true);
    check(!!p1, "首次带缓存寻路成功");
    const p2 = map2.findPath(start, end, true);
    check(!!p2 && p2.length === p1!.length, "同帧再次寻路命中缓存（不被限流）");

    // addObstacle / removeObstacle
    const map3 = new GridMap(emptyMap(24, 14));
    check(map3.canPlaceBuilding(-250, 100, 32, 32) === true, "新地图可放置");
    map3.addObstacle(new Vec2(-250, 100), 32, 32);
    check(map3.canPlaceBuilding(-250, 100, 32, 32) === false, "addObstacle 后不可放置");
    map3.removeObstacle(new Vec2(-250, 100), 32, 32);
    check(map3.canPlaceBuilding(-250, 100, 32, 32) === true, "removeObstacle 后恢复可放置");
}

// ---------------------------------------------------------------------------
// 3. RVO2 避让
// ---------------------------------------------------------------------------
function testRVO(): void {
    section("3. RVO2 规范化后避让（多单位同向汇聚，符合塔防怪物行进用法）");

    const rvo = new RVOSimulator();
    rvo.processObstacles();

    // 6 个 Agent：起点 y 与目标 y 交错（迫使路径互相穿插），目标点间距 ≥ 24（> 2×半径）
    // 注：不测「对称迎面对撞」—— vanilla RVO 在同向速度完全镜像时会顶死，旧工程怪物是沿路同向汇聚，不涉及该场景。
    const radius = 10;
    const startYs = [60, -36, 36, -12, -60, 12];
    const goalYs = [-60, -36, -12, 12, 36, 60];
    const agents: Agent[] = [];
    const goals: Vec2[] = [];

    for (let i = 0; i < 6; i++) {
        const agent = new Agent(i + 1, radius, new Vec2(-170 + i * 10, startYs[i]), 60, 1);
        rvo.addAgent(agent);
        agents.push(agent);
        goals.push(new Vec2(160, goalYs[i]));
    }

    const dt = 0.04;
    let minPairDist = Number.POSITIVE_INFINITY;
    let steps = 0;
    const maxSteps = 900;

    for (; steps < maxSteps; steps++) {
        let allArrived = true;
        for (let i = 0; i < agents.length; i++) {
            const a = agents[i];
            const diff = goals[i].minus(a.position_);
            if (diff.length() > 6) {
                allArrived = false;
                const dir = diff.normalize();
                a.prefVelocity_.x = dir.x * 50;
                a.prefVelocity_.y = dir.y * 50;
            } else {
                a.prefVelocity_.x = 0;
                a.prefVelocity_.y = 0;
            }
        }
        rvo.run(dt);

        for (let i = 0; i < agents.length; i++) {
            for (let j = i + 1; j < agents.length; j++) {
                const d = agents[i].position_.minus(agents[j].position_).length();
                if (d < minPairDist) {
                    minPairDist = d;
                }
            }
        }
        if (allArrived) {
            break;
        }
    }

    const reached = agents.every((a, i) => a.position_.minus(goals[i]).length() <= 8);
    console.log(`  完成步数=${steps} 最小两两间距=${minPairDist.toFixed(2)}（半径和=20）`);
    check(reached, "6 个交错汇聚的 Agent 全部到达各自目标");
    check(minPairDist >= 18, `Agent 未发生明显穿透（minDist=${minPairDist.toFixed(2)} ≥ 18）`);
}

// ---------------------------------------------------------------------------
// 4. 状态机 + 战斗全流程
// ---------------------------------------------------------------------------
interface BattleResult {
    transitions: Record<string, string[]>;
    attackCount: number;
    damageCount: number;
    deadCount: number;
    removeCount: number;
    monsterAttackCount: number;
    finalSignature: string;
    finalObjects: string;
    attackEvents: number;
}

function makeStats(overrides: Partial<UnitStats> & { kind: UnitStats["kind"]; group: number; hp: number }): UnitStats {
    return {
        atk: 0,
        atkRange: 0,
        alertRange: 0,
        attackInterval: 1,
        attackWindup: 0.2,
        attackRecovery: 0.1,
        moveSpeed: 0,
        radius: 14,
        ...overrides,
    } as UnitStats;
}

function runBattle(): BattleResult {
    const map = new GridMap(emptyMap(24, 14));
    const sim = new FSimulator({ map });

    const basePos = new Vec2(300, 0);
    const base = new FUnit(sim, basePos, makeStats({
        kind: "base", group: UnitGroupId.Player, name: "基地", hp: 1000, radius: 30, canChase: false,
    }));
    const hero = new FUnit(sim, new Vec2(40, 0), makeStats({
        kind: "hero", group: UnitGroupId.Player, name: "猫星人·远程", hp: 200,
        atk: 15, atkRange: 130, alertRange: 150, attackInterval: 0.6,
        attackWindup: 0.15, attackRecovery: 0.1, moveSpeed: 70, radius: 14,
    }));
    const tower = new FUnit(sim, new Vec2(120, 60), makeStats({
        kind: "tower", group: UnitGroupId.Player, name: "箭塔", hp: 300,
        atk: 20, atkRange: 160, alertRange: 160, attackInterval: 0.9,
        attackWindup: 0.2, attackRecovery: 0.1, moveSpeed: 0, radius: 16, canChase: false,
    }));
    sim.addUnit(base);
    sim.addUnit(hero);
    sim.addUnit(tower);

    const monsters: FUnit[] = [];
    const yOffsets = [-100, -50, 0, 50, 100];
    for (let i = 0; i < yOffsets.length; i++) {
        const m = new FUnit(sim, new Vec2(-340, yOffsets[i]), makeStats({
            kind: "monster", group: UnitGroupId.Enemy, name: `怪物${i + 1}`, hp: 70,
            atk: 6, atkRange: 36, alertRange: 110, attackInterval: 1.0,
            attackWindup: 0.15, attackRecovery: 0.1, moveSpeed: 55, radius: 12,
        }));
        m.setMoveGoal(basePos.clone());
        sim.addUnit(m);
        monsters.push(m);
    }

    const transitions: Record<string, string[]> = {};
    for (const m of monsters) {
        transitions[m.unitName] = [String(m.stateId)];
    }

    const stats = { attackCount: 0, damageCount: 0, deadCount: 0, removeCount: 0, monsterAttackCount: 0 };
    sim.onEvent = (evt: SimEvent) => {
        switch (evt.type) {
            case SimEventType.ATTACK:
                stats.attackCount++;
                if (evt.unit.group === UnitGroupId.Enemy) {
                    stats.monsterAttackCount++;
                }
                break;
            case SimEventType.DAMAGE:
                stats.damageCount++;
                break;
            case SimEventType.DEAD:
                stats.deadCount++;
                break;
            case SimEventType.REMOVE:
                stats.removeCount++;
                break;
            default:
                break;
        }
    };

    const dt = 0.04;
    for (let frame = 0; frame < 750; frame++) {
        sim.update(dt);
        for (const m of monsters) {
            const sid = String(m.stateId);
            const list = transitions[m.unitName];
            if (list[list.length - 1] !== sid) {
                list.push(sid);
            }
        }
    }

    const finalSignature = sim.objects
        .map((u) => `${u.id}:${u.kind}:${u.group}:${u.hp.toFixed(2)}:${u.pos.x.toFixed(2)}:${u.pos.y.toFixed(2)}`)
        .join("|");
    const finalObjects = sim.objects.map((u) => `${u.kind}(${u.unitName})`).join(", ");

    return { ...stats, transitions, finalSignature, finalObjects, attackEvents: stats.attackCount };
}

function testBattle(): void {
    section("4. 状态机 + 战斗全流程（FSimulator + FUnit + FAI）");

    const result = runBattle();

    console.log("  状态迁移序列：");
    for (const name of Object.keys(result.transitions)) {
        console.log(`    ${name}: ${result.transitions[name].join(" → ")}`);
    }
    console.log(`  事件统计：attack=${result.attackEvents} damage=${result.damageCount} dead=${result.deadCount} remove=${result.removeCount} monsterAttack=${result.monsterAttackCount}`);
    console.log(`  存活对象：${result.finalObjects}`);

    let allHaveMove = true;
    let allHaveAttack = true;
    let allHaveDead = true;
    for (const name of Object.keys(result.transitions)) {
        const seq = result.transitions[name];
        if (!seq.includes(FStateId.MOVE)) allHaveMove = false;
        if (!seq.includes(FStateId.ATTACK)) allHaveAttack = false;
        if (!seq.includes(FStateId.DEAD)) allHaveDead = false;
    }
    check(allHaveMove, "全部怪物都经历过 MOVE（沿路推进）");
    check(allHaveAttack, "全部怪物都经历过 ATTACK（进入攻击/被攻击流程）");
    check(allHaveDead, "全部怪物都经历过 DEAD");
    check(result.deadCount === 5 && result.removeCount === 5, "5 只怪物死亡并回收", {
        dead: result.deadCount, remove: result.removeCount,
    });
    check(result.attackCount > 0 && result.damageCount > 0, "攻击与伤害事件已发生");
    check(result.monsterAttackCount > 0, "怪物也发起过攻击（状态机双向都跑通）");
    check(result.finalObjects === "base(基地), hero(猫星人·远程), tower(箭塔)", "场上仅剩玩家方 3 个单位", result.finalObjects);

    // 确定性：同一输入跑两次，结果逐字段一致
    const again = runBattle();
    check(result.finalSignature === again.finalSignature, "同输入两次仿真结果完全一致（确定性）");
    check(
        JSON.stringify(result.transitions) === JSON.stringify(again.transitions),
        "同输入两次状态迁移序列完全一致",
    );
}

// ---------------------------------------------------------------------------
// 5. 状态机的打断/控制规则
// ---------------------------------------------------------------------------
function testControlStates(): void {
    section("5. 状态机控制规则（眩晕/受击/死亡）");

    const sim = new FSimulator({ map: null });
    const target = new FUnit(sim, new Vec2(500, 0), makeStats({
        kind: "base", group: UnitGroupId.Player, hp: 100, radius: 20, canChase: false,
    }));
    sim.addUnit(target);

    const monster = new FUnit(sim, new Vec2(0, 0), makeStats({
        kind: "monster", group: UnitGroupId.Enemy, hp: 100, moveSpeed: 60,
        atk: 5, atkRange: 30, alertRange: 60, radius: 12,
    }));
    monster.setMoveGoal(new Vec2(400, 0));
    sim.addUnit(monster);

    sim.step(3);
    check(monster.stateId === FStateId.MOVE, "前进中的怪物处于 MOVE", monster.stateId);

    // 眩晕：force 成功，且眩晕中拒绝再次眩晕/受击
    const stunned = monster.stun(1.0);
    check(stunned === true, "MOVE 状态被眩晕打断");
    check(monster.stateId === FStateId.STUN, "进入 STUN", monster.stateId);
    check(monster.stun(1.0) === false, "STUN 中再次眩晕被拒绝");
    check(monster.hit(0.2) === false, "STUN 中受击硬直被拒绝");

    // 眩晕期间不移动
    const posBefore = monster.pos.clone();
    sim.step(10);
    check(monster.pos.x === posBefore.x && monster.pos.y === posBefore.y, "STUN 期间不移动");

    // 1 秒（25 帧）后应恢复
    sim.step(20);
    check(monster.stateId !== FStateId.STUN, `眩晕计时结束离开 STUN（当前=${monster.stateId}）`);
    sim.step(5);
    check(monster.stateId === FStateId.MOVE, "恢复后重新决定继续 MOVE", monster.stateId);

    // 受击硬直：可打断 MOVE，结束后回待机再由 AI 决定
    const hitOk = monster.hit(0.3);
    check(hitOk === true, "MOVE 状态被受击打断");
    check(monster.stateId === FStateId.HIT, "进入 HIT", monster.stateId);
    sim.step(10); // 0.4s > 0.3s
    check(monster.stateId !== FStateId.HIT, `受击计时结束离开 HIT（当前=${monster.stateId}）`);

    // 死亡：任何状态都能进入，且死亡后 force 无效
    sim.step(2);
    monster.takeDamage(9999, null);
    check(monster.stateId === FStateId.DEAD, "死亡进入 DEAD", monster.stateId);
    check(monster.stun(1.0) === false, "DEAD 后眩晕被拒绝");
    check(monster.hit(0.2) === false, "DEAD 后受击被拒绝");
    sim.step(2);
    check(monster.valid === true, "死亡表现期间仍保留（valid=true）");
    sim.step(10); // 0.4s > deathDuration 0.3s
    check(monster.valid === false, "死亡表现结束 valid=false");
    sim.step(1);
    check(!sim.objects.includes(monster), "无效单位被模拟器回收");
}

// ---------------------------------------------------------------------------
// 6. 障碍地图上 A* + RVO 绕行
// ---------------------------------------------------------------------------
function testObstacleDetour(): void {
    section("6. 障碍地图上 A* + RVO 绕行");

    // 24x14 格，中心 (384,224)。
    // 中间一堵竖墙：x∈[-16,16]，y∈[-140,224]（上方封闭，下方留缺口）
    const wall: { x: number; y: number }[] = [
        { x: -16, y: -140 },
        { x: 16, y: -140 },
        { x: 16, y: 224 },
        { x: -16, y: 224 },
    ];
    const mapData: GridMapData = { size: { width: 24, height: 14 }, collides: [wall], element: [] };
    const sim = new FSimulator({});
    const map = new GridMap(mapData, { rvo: sim.rvo, getFrameIndex: () => sim.frameIndex });
    sim.map = map;

    const goal = new Vec2(300, 100);
    const monster = new FUnit(sim, new Vec2(-300, 100), makeStats({
        kind: "monster", group: UnitGroupId.Enemy, hp: 100, moveSpeed: 70, radius: 12,
    }));
    monster.setMoveGoal(goal);
    sim.addUnit(monster);

    let reached = false;
    let minDist = Number.POSITIVE_INFINITY;
    for (let i = 0; i < 1200; i++) {
        sim.step(1);
        const d = monster.pos.minus(goal).length();
        if (d < minDist) minDist = d;
        if (d <= 12) {
            reached = true;
            break;
        }
    }

    console.log(`  终点距离=${monster.pos.minus(goal).length().toFixed(2)} 最近距离=${minDist.toFixed(2)} 状态=${monster.stateId}`);
    check(reached, "怪物经缺口绕过竖墙到达目标点");
    check(!map.isInBuilding(monster.pos.x, monster.pos.y), "怪物全程不在障碍内");
}

// ---------------------------------------------------------------------------
// 7. 固定步长累积器（帧率无关）
// ---------------------------------------------------------------------------
function testAccumulator(): void {
    section("7. 固定步长累积器（帧率无关）");

    const sim = new FSimulator({ dt: 0.04 });
    const sim2 = new FSimulator({ dt: 0.04 });

    function spawn(s: FSimulator): FUnit {
        const m = new FUnit(s, new Vec2(0, 0), makeStats({
            kind: "monster", group: UnitGroupId.Enemy, hp: 1000, moveSpeed: 60, radius: 12,
        }));
        m.setMoveGoal(new Vec2(400, 0));
        s.addUnit(m);
        return m;
    }
    const a = spawn(sim);
    const b = spawn(sim2);

    // 同样总时长 1.0s：一个每帧 1/60，一个每帧 1/30
    for (let i = 0; i < 60; i++) sim.update(1 / 60);
    for (let i = 0; i < 30; i++) sim2.update(1 / 30);

    check(sim.frameIndex === sim2.frameIndex && sim.frameIndex === 25, `逻辑帧数一致且==25（${sim.frameIndex}/${sim2.frameIndex}）`);
    check(a.pos.x === b.pos.x && a.pos.y === b.pos.y, "不同渲染帧率下位移完全一致", { a: a.pos.x, b: b.pos.x });
}

// ---------------------------------------------------------------------------
function main(): void {
    testAStar();
    testGridMap();
    testRVO();
    testBattle();
    testControlStates();
    testObstacleDetour();
    testAccumulator();

    console.log(`\n================ 结果：PASS ${passCount} / FAIL ${failCount} ================`);
    if (failCount > 0) {
        process.exitCode = 1;
    }
}

main();
