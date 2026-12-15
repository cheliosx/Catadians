# Catadians（猫星人）

一款以猫为主题的游戏：猫星人联合星球上的动物伙伴发展科技、修筑城防，抵御外星怪物的入侵，并出村远征。

**目标平台**：微信小游戏 / 抖音小游戏 · 竖版　**美术**：像素 2D · 2.5D 等距斜角　**玩法**：塔防 + 可操作远程角色 + 村庄经营 + 关卡制远征

> **当前进度（P0 骨架）**：已完成「减法 Fork」——验证过的 AStar / RVO2 / 地图核心规范化移植、AI 改为显式状态机、逻辑与显示分离（显示层为色块+文字占位，预留 Spine 接入）、ExcelToGame 导表链路、59 项纯 Node 仿真断言全部通过。

---

## 文档

| 文档 | 内容 |
| --- | --- |
| [猫星人-游戏设计文档.md](猫星人-游戏设计文档.md) | GDD：世界观、核心玩法、系统模块、已确认的 7 项方向 |
| [猫星人-项目开发计划.md](猫星人-项目开发计划.md) | 技术选型、阶段排期、12 个模块（M1–M12）展开、验算体系、复用/改造边界 |
| [猫星人-工程梳理与重构方案.md](猫星人-工程梳理与重构方案.md) | 旧工程问题梳理、状态机设计、规范化清单、重构中修复的问题、验证结果 |

---

## 目录结构

```
assets/
  excel/                      ExcelToGame 导出的运行时 JSON（生成物）
  script/
    excel/                    ExcelToGame 导出的 TS 读取层（生成物，禁手改）
    fight/
      core/                   纯逻辑层（零 Cocos 依赖）：
        math/Vec2.ts
        path/AStar.ts
        rvo/                  RVO2（Agent/KdTree/RVOSimulator/RVOMath/Obstacle）
        map/                  FIntersection / MapCollision / GridMap
        ai/                   StateMachine / FStateId / FStateArgs / FAI / state/*
        unit/FUnit.ts         战斗单位最小核心
        FSimulator.ts         固定步长战斗循环（dt=0.04）
        index.ts              逻辑层统一出口
      view/                   显示层（Cocos Component，占位）
        IUnitRenderer.ts      渲染接口（后续 Spine 实现它即可）
        BlockUnitRenderer.ts  色块 + 血条 + 文字（名字/血量/状态）
        FightStage.ts         绑定 FSimulator，每帧同步逻辑 → 视图
sim/                          纯 Node 仿真验证脚本（不依赖 Cocos）
  verify.ts
  tsconfig.json
tools/
  ExcelToGame/                表格导出工具（git submodule）
  export-excel.mjs            一键导表：xlsx → JSON + TS → assets
表格管理/
  数值表/                     策划表格（*.xlsx，当前含工具自带 example 样例）
settings/                     Cocos Creator 3.8.7 工程设置（设计分辨率 750×1334 竖屏）
```

---

## 快速开始

### 1. 逻辑层仿真验证（无需 Cocos 编辑器）

```bash
tsc -p sim/tsconfig.json
node sim/dist/sim/verify.js
```

预期：`PASS 59 / FAIL 0`。覆盖 A*、GridMap、RVO2 避让、状态机全流程（MOVE→ATTACK→DEAD）、眩晕/受击/死亡打断规则、障碍绕行、固定步长帧率无关性、两次运行确定性一致。

### 2. 导表（ExcelToGame）

```bash
# 首次或工具更新后：编译工具
cd tools/ExcelToGame && dotnet build -c Release

# 每次改表后：导出并同步到 assets
node tools/export-excel.mjs
```

- 输入：`表格管理/数值表/*.xlsx`（ExcelToGame 的 Sheet 规范：第 1 行注释 / 第 2 行字段名 / 第 3 行类型 / 第 4 行起数据 / 首列符号 / 末列 END）
- 输出：`assets/excel/*.json`、`assets/script/excel/*.ts`、`assets/excel/l10n/*.json`

### 3. 在 Cocos Creator 中打开

用 **Cocos Creator 3.8.7** 打开本目录（`settings/` 已包含工程配置）。

显示层当前是占位实现：在 Canvas 下建节点挂 `FightStage`，用入口脚本构造 `FSimulator` 并 `stage.bind(sim)` 即可看到色块 + 文字（`BlockUnitRenderer`）。入口示例代码见《猫星人-工程梳理与重构方案.md》§4.2。

**以后接 Spine**：新增 `SpineUnitRenderer implements IUnitRenderer`，替换 `FightStage.createView()` 即可，逻辑层与同步流程不变。

---

## 技术要点

- **逻辑与显示分离**：`fight/core/**` 零 `cc` 依赖、零 excel 依赖；`fight/view/**` 只读逻辑字段并调用 `sim.update(dt)`。逻辑事件（`ADD/REMOVE/DAMAGE/DEAD/ATTACK`）只做数据通知。
- **AI 状态机**：参考 card_client 范式 —— `StateMachine` + `State` + `FStateArgs` 类型表 + `FAI`。状态：`IDLE / MOVE / ATTACK / HIT / STUN / DEAD`；单位行为差异由 `UnitStats` 数据字段表达（`canChase`、`alertRange`、`moveGoal` 等），不再堆 if/else、不再按种类写 AI 子类。
- **核心保真**：AStar、RVO2 算法逻辑未改；`Vec2.length()` 保留旧实现 5 位小数口径；`GridMap` 保留旧 `FMap` 的网格换算、寻路缓存、同帧限流与建筑占位语义。
- **已知备注**：旧 `FMap.addObstacle` 只更新建筑占位图、不更新 `aStar`（城墙不阻挡寻路）；本仓库保持原行为，若玩法需要城墙阻挡怪物寻路，再同步 `aStar.updateObstacle`。

---

## 致谢 / 第三方

- 表格导出工具：[cheliosx/ExcelToGame](https://github.com/cheliosx/ExcelToGame)（submodule，MIT）
- 战斗手感与 AI 分层范式参考：card_client（内部工程）

## License

MIT（见 [LICENSE](LICENSE)）
