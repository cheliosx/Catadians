# Catadians（猫星人）

一款以猫为主题的游戏：猫星人联合星球上的动物伙伴发展科技、修筑城防，抵御外星怪物的入侵，并出村远征。

**目标平台**：微信小游戏 / 抖音小游戏 · 竖版　**美术**：像素 2D · 2.5D 等距斜角　**玩法**：塔防 + 可操作远程角色 + 村庄经营 + 关卡制远征

> **当前进度（P0 骨架 + 数值/主界面预制体化 + 美术升级）**：已完成「减法 Fork」——验证过的 AStar / RVO2 / 地图核心规范化移植、AI 改为显式状态机、逻辑与显示分离、ExcelToGame 导表链路；主界面已改为 **纯预制体驱动**（2250×4002 世界地图、摇杆行走、镜头跟随滚动、点击建筑弹出信息/升级面板、四出怪口按波次刷怪），并建立 4 张数值表（角色升级 / 建筑升级 / 怪物 / 出怪波次，参考《魔兽世界》护甲/暴击/急速体系）；地图已替换为 **AI 图片生成的手绘风世界地图**（中心石质广场、四座石拱门出怪口、环绕广场的六块建筑空地、池塘与森林边缘），主角与怪物改用 **C1779 Spine 动画**，建筑与出怪口漩涡贴图取自 C1779 附送美术；`verify.js` 59 项、`sdk-verify.js` 148 项、`home-verify.js` 95 项、`balance-verify.js` 40 项纯 Node 仿真断言全部通过。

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
  excel/                      ExcelToGame 导出的运行时 JSON（生成物，已设为 Asset Bundle：excel）
  resources/                  resources Bundle（界面预制体与美术，功能模块表 path 对应此处相对路径）
    art/                      美术资源（sprite-frame 类型 PNG）
      world/map_bg.png        世界地图 2250×4002（AI 图片生成：中央石质广场 + 四座石拱门 + 六块建筑空地 + 池塘/森林）；world/portal.png 出怪口紫蓝漩涡贴图
      buildings/*.png         7 种建筑贴图（C1779 附送素材：House2/Commonhouse1&3/House1&4/watchtower/Goldmine）
      ui/*.png                HUD / 摇杆 / 面板 / 按钮 / 血条 / 等级牌 / 资源图标等
    spine/                    C1779 Spine 3.8 动画资源（json + atlas + png，Cocos 导入为 sp.SkeletonData）
      hero/3001_Lucius.*      主角：待机 idle / 移动 run / 攻击 attack_melee_* / 死亡 die 等（皮肤 skin_default）
      monster/4001.*          森林史莱姆（蓝色史莱姆 Spine）
      monster/Goblin_Raider.* 荒野野猪形态（哥布林掠袭者 Spine）
      monster/Goblin_Archer.* 暗影狼形态（哥布林弓手 Spine）
      monster/Hobgoblin.*     兽人步兵（大地精勇士 Spine）
      monster/Miniboss_Barduk.* BOSS 巨魔首领（Barduk 首领 Spine）
    view/
      home/home_view.prefab            主界面（HomeView，功能模块 101，单例）：Backdrop + MapLayer/HudLayer/PanelLayer 容器
      home/home_map.prefab             世界地图预制体（2250×4002，中心为猫猫城堡）：Bg / Portals(Portal_1..4 漩涡 + 名称) / Buildings(Building_* 带选中环与等级牌) / Hero(HeroSpine 挂 sp.Skeleton) / CastleHpBar / Monsters，根节点挂 CameraFollow
      home/home_hud.prefab             顶部资源/波次/头像 + 底部倒计时/战斗按钮 + 提示 Toast（HomeHudView）
      home/home_joystick.prefab        虚拟摇杆（JoystickView）
      home/home_building_panel.prefab  建筑信息/升级面板（BuildingPanelView）
      home/home_monster.prefab         怪物表现预制体（MonsterView：Body 挂 sp.Skeleton + HpBar 血条）
      fight/fight_view.prefab          战斗界面占位（FightView，功能模块 102）
      common/common_tips_view.prefab   通用弹窗占位（TipsView，功能模块 103，顶层浮窗 Spine=1）
  scene/Main.scene            Main 场景（Canvas/Camera + layer0/layer1/layerSys + Loading/ShortLoading + ViewManage + Main）
  script/
    Main.ts                   主场景入口：分辨率适配 → 载入配置 → SDK 登录（内部先取服务器配置）→ ViewManage 打开主界面
    excel/                    ExcelToGame 导出的 TS 读取层（生成物，禁手改）
    game/home/                主界面纯逻辑层（零 Cocos 依赖，可在 Node 仿真）：
      GameConfig.ts           数值表类型、表 → 配置构建、地图/布局/出怪口常量、魔兽风格公式（护甲减伤/耐力转生命/暴击/急速/DPS）
      HomeSim.ts              资源产出 / 建筑选择与升级 / 摇杆移动 / 波次倒计时与出怪 / 怪物围城 / 防御塔与主角自动攻击 / 经验升级
      HomeCamera.ts           摄像机/地图滚动计算（空闲区域居中 + 地图边界夹紧，支持不同屏幕高度）
    global/
      G.ts                    全局入口（_G：excel / viewManage / userData / halfWidth / halfHeight）
      R.ts                    资源管理（_R.instantiatePrefab / loadPrefab）+ RFunctionId 功能 id 枚举
      ExcelDataEx.ts          从 bundle excel 载入全部 JSON 表格与 zh-Hans 多语言
    view/
      ViewObject.ts           窗口基类（show/close/单例缓存/父界面返回/事件回调）
      ViewManage.ts           窗口管理器（按功能模块表 id 加载、置顶、关闭、缓存单例、加载遮罩）
      LongLoadView.ts         长加载进度条界面（代码构建占位）
      ShortLoadView.ts        短暂加载遮罩（代码构建占位）
      HomeView.ts             主界面视图：加载 home_* 预制体，逐帧把 HomeSim 状态同步到地图/怪物/HUD/面板，处理建筑点击与升级
      view/home/              HomeView 子组件（均挂在对应预制体根节点）：
        HomeHudView.ts        HUD 数值刷新、提示 Toast、战斗按钮脉冲与回调
        JoystickView.ts       摇杆触摸/拖动 → 归一化方向 (dirX, dirY) 与摇杆帽回中
        CameraFollow.ts       地图根节点平移跟随主角（指数平滑 + 边界夹紧）
        BuildingPanelView.ts  建筑信息面板：名称/等级/描述/当前属性/下一级预览/升级费用/升级与关闭按钮
        MonsterView.ts        怪物 Spine 动画（移动 run / 攻击 attack_melee_1）、血条填充与朝向翻转
      FightView.ts / TipsView.ts   占位视图（ViewObject 子类）
      ViewUiUtil.ts           占位 UI 构建工具（Graphics + Label + Button）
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
extensions/
  catstar-sdk/                猫星人客户端 SDK（Cocos 扩展，asset-db 挂载 ./assets → db://catstar-sdk/*）
    package.json              扩展清单：contributions.asset-db.mount ./assets
    assets/                   SDK 源码（对接 JavaGameService 登录服）
      core/                   纯逻辑层（零 Cocos 依赖）：
        LoginTypes.ts         协议类型 / 错误码 / 渠道 / 充值订单 / 广告结果
        Sha256.ts             纯 TS SHA-256 与 HMAC-SHA256（不依赖 crypto，全平台可用）
        Signer.ts             X-Access-Id / X-Timestamp / X-Nonce / X-Sign 签名头
        HttpTransport.ts      HTTP 传输抽象 + XMLHttpRequest 实现
        HttpClient.ts         JSON 请求 / 统一响应解析 / 自动签名
        LoginApi.ts           登录服各接口封装（config/login/register/me/refresh/logout）
        SessionStore.ts       会话持久化（accessId + secret + expiresAt）与设备标识
        EnvDetect.ts          运行环境 → 登录方式（password / wechat_mini / douyin_mini）
        LoginClient.ts        通用认证客户端（配置 / 会话 / 登录接口 / 签名接口）
        PlatformApi.ts        IPlatformApi 抽象接口 + PlatformApi 抽象基类（登录/充值/看广告/埋点）
      platform/               各平台实现（均继承 PlatformApi，各自实现平台能力）：
        H5Api.ts              测试环境 / Web：弹账号密码界面；充值/看广告为联调模拟实现
        WeChatGameApi.ts      微信小游戏：wx.login / wx 激励视频 / wx 埋点；充值占位
        DouyinGameApi.ts      抖音小游戏：tt.login / tt 激励视频 / tt 埋点；充值占位
        MiniGameAuth.ts       wx.login / tt.login 授权 code
      view/
        LoginPanel.ts         测试环境账号密码登录界面（代码构建的占位 UI，需场景内有 Canvas）
      Sdk.ts                  装配层：按运行环境创建 H5Api / WeChatGameApi / DouyinGameApi 实例 + 全局 sdk
      index.ts                SDK 统一出口
  funplay-cocos-mcp/          Cocos Creator MCP 扩展
sim/                          纯 Node 仿真验证脚本（不依赖 Cocos）
  verify.ts                   战斗逻辑 59 项断言
  sdk-verify.ts               SDK 断言（含本地假 JavaGameService 服务，148 项）
  home-verify.ts              主界面逻辑 95 项断言（表驱动：资源/升级/摇杆移动/倒计时/出怪/围城停驻/镜头边界）
  balance-verify.ts           数值与平衡 40 项断言（魔兽公式、波次难度曲线、无升级/自动升级整局模拟）
  tsconfig.json
tools/
  ExcelToGame/                表格导出工具（git submodule）
  export-excel.mjs            一键导表：xlsx → JSON + TS → assets
server/                       JavaGameService 服务端（git submodule：登录服/游戏服/推送服/运营后台/公共模块）
表格管理/
  数值表/                     策划表格（*.xlsx）
    G_功能模块[function].xlsx  功能模块表（功能模块 / 主界面入口 / 功能预告）
    C-角色升级[hero].xlsx      角色 1-10 级：称号/经验/耐力/攻击强度/护甲/暴击/急速/移速
    B-建筑升级[building].xlsx  7 种建筑 × 5 级：升级费用/产出/攻击/生命/防御/人口上限/点击半径
    G-怪物[monster].xlsx       5 种怪物：史莱姆/野猪/暗影狼/兽人步兵/BOSS 巨魔首领
    G-出怪波次[wave].xlsx      10 波（波次 + 波次怪物两页签）：准备倒计时/通关奖励/出怪组（怪物/数量/延迟/间隔/出怪口）
    example[表格示例].xlsx     工具自带样例
settings/                     Cocos Creator 3.8.7 工程设置（设计分辨率 750×1334 竖屏；engine.json 已启用 spine-3.8 运行时以兼容 C1779 Spine 3.8.75 动画）
.vscode/                      VS Code 调试配置（server Java 四服务 + 复合启动 + Admin Web，cwd 指向 server/）
```

> `tools/ExcelToGame` 与 `server` 为 git submodule；新环境克隆仓库后执行 `git submodule update --init --recursive` 拉取子模块源码。`server` 为 [cheliosx/JavaGameService](https://github.com/cheliosx/JavaGameService)（登录服 8081 / 游戏服 8082 / 推送服 8083 / 运营后台 8084），启动与配置见 `server/README.md`。

---

## 快速开始

### 1. 逻辑层仿真验证（无需 Cocos 编辑器）

```bash
tsc -p sim/tsconfig.json
node sim/dist/sim/verify.js
node sim/dist/sim/sdk-verify.js
node sim/dist/sim/home-verify.js
node sim/dist/sim/balance-verify.js
```

预期：`verify.js` 输出 `PASS 59 / FAIL 0`，覆盖 A*、GridMap、RVO2 避让、状态机全流程（MOVE→ATTACK→DEAD）、眩晕/受击/死亡打断规则、障碍绕行、固定步长帧率无关性、两次运行确定性一致；`sdk-verify.js` 输出 `PASS 148 / FAIL 0`，覆盖 SHA-256/HMAC 与签名头、环境判定、配置下发、H5Api/WeChatGameApi/DouyinGameApi 登录、`me`/`refresh`/`logout` 签名接口、会话持久化、各平台充值/看广告/埋点差异（含假 `wx`/`tt` 的激励视频完成/中断/报错/重试/配置广告位）及各类网络异常；`home-verify.js` 输出 `PASS 95 / FAIL 0`，表驱动覆盖初始状态、摇杆移动/边界、建筑命中/选中/升级/资源不足/满级、资源产出与小数累积、倒计时/出怪/波次奖励/经验升级、怪物在城堡外围 `CASTLE_STOP_RADIUS` 停驻攻击、镜头跟随与地图边界夹紧；`balance-verify.js` 输出 `PASS 40 / FAIL 0`，验证 4 张表结构、魔兽公式、波次威胁曲线平滑递增，以及「不升级策略第 5 波失守、自动升级策略通关 10 波」。

> `temp/gen_tables.py` 为 4 张数值表的生成脚本（改数值后可重新生成 xlsx 再执行 `node tools/export-excel.mjs`）；`temp/gen_art.py` 为早期占位像素美术生成脚本（当前地图/建筑/主角/怪物已分别替换为 AI 生成地图、C1779 附送建筑与 C1779 Spine 动画，仅 HUD/UI 贴图仍沿用该脚本输出）。

### 2. 导表（ExcelToGame）

```bash
# 首次或工具更新后：编译工具
cd tools/ExcelToGame && dotnet build -c Release

# 每次改表后：导出并同步到 assets
node tools/export-excel.mjs
```

- 输入：`表格管理/数值表/*.xlsx`（ExcelToGame 的 Sheet 规范：第 1 行注释 / 第 2 行字段名 / 第 3 行类型 / 第 4 行起数据 / 首列符号 / 末列 END）
- 输出：`assets/excel/*.json`、`assets/script/excel/*.ts`、`assets/excel/l10n/*.json`
- 注意：ExcelToGame 的 `number` 按整数解析，小数时间字段（`attackInterval` / `startDelay` / `interval`）必须声明为 `float`；导表后在 Cocos 编辑器中刷新 `assets/excel`（AssetDB 重新导入），否则预览可能仍使用旧的 JSON 缓存。

### 3. 在 Cocos Creator 中打开

用 **Cocos Creator 3.8.7** 打开本目录（`settings/` 已包含工程配置）。

显示层当前是占位实现：在 Canvas 下建节点挂 `FightStage`，用入口脚本构造 `FSimulator` 并 `stage.bind(sim)` 即可看到色块 + 文字（`BlockUnitRenderer`）。入口示例代码见《猫星人-工程梳理与重构方案.md》§4.2。

**以后接 Spine**：新增 `SpineUnitRenderer implements IUnitRenderer`，替换 `FightStage.createView()` 即可，逻辑层与同步流程不变。

### 4. 场景管理与 Main 场景

参考 card_client 的 `ViewManage` / `ViewObject` 实现，界面由功能模块表 `G_功能模块[function].xlsx` 驱动：

```
启动流程：
  Main.onLoad  → 绑定 _G.viewManage、计算半屏尺寸、设置竖版适配策略
  Main.start   → ViewManage.startLongLoad() → _G.load()（ExcelDataEx 从 bundle "excel" 载入全部 JSON）
               → sdk.login()：① 请求 /api/client/config → ② 测试环境弹出账号密码登录界面（登录/注册）
                              → 成功后写入 _G.userData；配置/登录失败在长加载界面显示原因并提供「重试」
               → ViewManage.showViewObject(RFunctionId.home_view)   // 101
               → 查 _G.excel.function.functionEntityMap.findById(101) 得 path / instance / Spine ...
               → _R.instantiatePrefab("view/home/home_view", layer0)
               → node.getComponent(ViewObject) 注入 viewManage，homeView.show()
```

- `ViewObject`：挂在每个界面预制体根节点上；`show(prev?)` 可选隐藏上一界面，`close()` 恢复上一界面并按 `instance` 决定移除父节点（单例缓存）或销毁节点；`getViewName()` 供按名称查找。
- `ViewManage`（挂在 Main 场景 Canvas 上）：`showViewObject(id)` 挂 `layer0`，`showTopViewObject(id)` 挂 `layer1` 顶层浮窗；提供 `getTopView / getViewByName / getViewByPath / closeAllViewOnCurrView / closeAllViewBottomCurrView / getMountedTopViewNode / clearAllViewObjects`；`Spine=1` 时对界面第二个子节点播放弹跳缩放动效。
- `Main.scene`：`Canvas`（UITransform / Canvas / ViewManage / Main）+ `Camera`（2D 正交）+ `layer0` / `layer1` / `layerSys` + `Loading`（LongLoadView）/ `ShortLoading`（ShortLoadView）。
- 功能模块表（`功能模块` 页签，主建表）：`id`（功能 id，每个新系统 +100）、`name`、`path`（resources 下预制体路径，不带扩展名）、`load`（是否预加载）、`instance`（1=单例全局缓存）、`open` / `otherOpen`（解锁条件预留）、`show`、`openTips`、`Spine`（1=通用弹窗缩放缓动）。同时保留 `主界面入口`（entrance）与 `功能预告`（foreshow）页签供后续系统使用。
- 导出后 `assets/excel` 作为 Asset Bundle（`assets/excel.meta` 的 `userData.isBundle = true`），`ExcelDataEx` 加载 bundle 后调用生成的 `ExcelData.init(tableName, json)`。

**新增界面步骤**

1. 在 `assets/resources/view/...` 创建 Prefab，根节点挂继承 `ViewObject` 的脚本并重写 `getViewName()`；
2. 在 `表格管理/数值表/G_功能模块[function].xlsx` 的 `功能模块` 页签加一行（`id / path / load / instance / Spine ...`），执行 `node tools/export-excel.mjs`；
3. 在 `assets/script/global/R.ts` 的 `RFunctionId` 登记 id，业务脚本调用 `_G.viewManage.showViewObject(RFunctionId.xxx)`（或 `showTopViewObject`），关闭调 `view.close()`。

**打开方式**：在 Cocos Creator 中打开 `assets/scene/Main.scene` 运行预览，启动后先走 SDK 登录（`sdk.login()` 内部先请求 `POST /api/client/config` 获取服务器配置，测试环境再弹出账号密码登录界面；登录服默认 `http://127.0.0.1:8081`，首次可直接点「注册并登录」或启动 `server` 中的登录服）。登录成功后控制台输出 `[Main] 登录成功`、`[HomeView] 主界面就绪: ...` 与 `[Main] 进入主界面完成: home_view`。

### 5. 主界面玩法（HomeSim / HomeView / 预制体驱动）

主界面入口为功能模块 `101 主界面（view/home/home_view）`。逻辑与显示分离：

- **纯逻辑层** `assets/script/game/home/`：`GameConfig.ts`（表驱动配置 + 魔兽风格公式 + 地图/建筑/出怪口常量）、`HomeSim.ts`（全部玩法规则，零 Cocos 依赖）、`HomeCamera.ts`（镜头跟随/边界计算，纯函数可单测）。
- **显示层** `assets/script/view/HomeView.ts` + `assets/script/view/home/*.ts`，全部由 Cocos Creator 预制体组装（**地图、建筑、主角、怪物、HUD、摇杆、信息面板均不再用 Graphics 代码绘制**）：

  | 预制体（`assets/resources/`） | 内容与职责 |
  | --- | --- |
  | `view/home/home_view.prefab` | 根节点挂 `HomeView`；子节点 `Backdrop`（全屏草地底色）+ `MapLayer` / `HudLayer` / `PanelLayer` 三个容器 |
  | `view/home/home_map.prefab` | 根节点 2250×4002，挂 `CameraFollow`；`Bg`（AI 生成的新 map_bg 贴图）、`Portals/Portal_1..4`（石拱门上的紫蓝漩涡贴图与名称）、`Buildings/Building_*`（7 座 C1779 建筑贴图 + `SelectRing` 选中环 + `LevelBadge/LevelLabel` 等级牌）、`Hero`（`HeroSpine` 子节点挂 `sp.Skeleton` 播放 3001_Lucius 动画）、`CastleHpBar`、`Monsters` 容器 |
  | `view/home/home_hud.prefab` | 挂 `HomeHudView`；顶部：头像/等级/昵称、波次横幅与进度条、四项资源（图标 + 数值）、设置按钮；底部：入侵倒计时条、战斗按钮、操作提示、Toast；`Top`/`Bottom`/`Tip` 用 Widget 贴边并各自拦截触摸（根节点不拦截地图点击） |
  | `view/home/home_joystick.prefab` | 挂 `JoystickView`；`Base` + `Knob`，触摸拖动输出归一化方向，松手回中 |
  | `view/home/home_building_panel.prefab` | 挂 `BuildingPanelView`；建筑名称/等级徽章/描述/当前属性/下一级预览/升级费用/升级按钮/关闭按钮 |
  | `view/home/home_monster.prefab` | 挂 `MonsterView`；`Body`（`sp.Skeleton`，运行时按怪物表 id 替换为对应 C1779 Spine 数据并播放 run / attack_melee_1）+ `HpBar`（背景 + 横向填充血条） |

- **世界地图（AI 图片生成）**：2250×4002（`GameConfig.MAP_HALF_W/H`），地图中心 `(0,0)` 为猫猫城堡。底图由图片生成工具（Seedream 5.0 Pro，竖版 9:16）生成后去除右下角水印并缩放至 2250×4002：中央为大型圆形石质广场（半径约 300 世界像素），四座石拱门出怪口通过土路连接广场，广场周围有六块泥土建筑空地，右上为池塘、四周为茂密森林。四个出怪口 `PORTALS` 与地图石拱门位置一一对应：`Portal_1` 北 `(-367,1464)`、`Portal_2` 东 `(850,480)`、`Portal_3` 南 `(414,-1544)`、`Portal_4` 西 `(-838,-486)`（出怪口贴图已替换为生成的紫蓝漩涡，叠加在石拱门洞内）。建筑初始布局（7 座）与六块泥土空地对应：村庄大厅 Lv1 `(0,0)`（中心广场）、居民小屋 Lv1 `(-352,416)`（西北空地）、秘术师营地 Lv2 `(276,376)`（东北空地）、伐木场 Lv1 `(-516,22)`（西空地）、哨塔 Lv1 `(512,-178)`（东空地）、矿场 Lv1 `(-241,-494)`（西南空地）、农田 Lv1 `(308,-484)`（东南空地）；建筑贴图使用 C1779 附送素材（House2 大厅 / Commonhouse 3 民居 / House1 秘术厅 / Commonhouse 1 伐木屋 / watchtower 哨塔 / Goldmine 矿场 / House4 农田谷仓）；初始资源 木材 220 / 矿石 140 / 食物 120 / 金币 110。
- **主角摇杆行走**：按住/拖动左下角摇杆 → `JoystickView` 输出 `(dirX, dirY)`（死区 0.12，长度 ≤1）→ 每帧 `HomeSim.setMoveInput`；主角按角色表 `moveSpeed`（Lv1 为 205 px/s）移动，限制在地图内缩 60 像素范围 `HERO_WORLD_BOUNDS`，左右移动自动翻转朝向。主角外观为 C1779 Spine `3001_Lucius`（皮肤 `skin_default`，显示缩放 0.85），静止播放 `idle`、行走播放 `run`，朝向通过节点 scaleX 翻转。
- **镜头跟随滚动**：地图根节点由 `CameraFollow` 反向平移实现滚动（指数平滑，速度 9），把空闲区域中心（顶部 HUD 170、底部 HUD 300，并随实际屏幕高度自适应）对准主角；焦点夹紧在地图边界，使空闲区域不露出地图外，且主角在四角边缘也不会被 HUD 遮挡（`sim/home-verify.ts` 第 8 节验证）。
- **点击建筑查看信息 / 升级**：点击地图根节点（触摸点经 `UITransform.convertToNodeSpaceAR` 转为世界坐标）→ `HomeSim.findBuildingAt` 按建筑表 `hitRadius` 命中 → 选中环高亮并在屏幕中央弹出 `home_building_panel`：显示名称、`Lv.X/5`、描述、当前属性（城堡显示当前耐久/上限与防御；产出建筑显示每秒产出；防御建筑显示攻击力）、下一级属性预览、升级费用（资源不足显示红色）。点击「升级」校验并扣费、等级 +1、属性替换为建筑表下一级数据（城堡同时提高最大耐久并回复增量）、等级牌更新；满级显示「已达最高等级」并禁用按钮；点击「关闭」或空地取消选中并隐藏面板。资源不足/成功均在顶部 Toast 提示。
- **倒计时与波次出怪**：首波准备倒计时取自波次表（60s），HUD 显示 `怪物入侵倒计时 Ns`；归零后当帧触发 `waveStart`（HUD 切换为红色「怪物入侵中！」、战斗按钮脉冲、Toast 提示「第 N 波怪物来袭！」），**下一帧开始**按 `波次怪物` 表从对应出怪口 `PORTALS` 的坐标刷怪（`home_monster` 预制体，按怪物表 id 加载对应 C1779 Spine：1 森林史莱姆→`4001` 蓝色史莱姆、2 荒野野猪→`Goblin_Raider`、3 暗影狼→`Goblin_Archer`、4 兽人步兵→`Hobgoblin`、5 巨魔首领→`Miniboss_Barduk`；移动播放 `run`、围城攻击播放 `attack_melee_1`，血条随当前生命填充、朝向随行进方向翻转）。
- **怪物行动与围城**：怪物向中心城堡移动，接近到距城堡中心 `CASTLE_STOP_RADIUS = 155` 时停驻并进入 `attacking` 状态（不会走进城堡中心），按怪物表 `attackInterval` 攻击城堡；城堡按建筑表 `defense` 使用魔兽护甲公式减伤，耐久归零则 `gameOver`（Toast「城堡陷落…」）。
- **自动防御与成长**：哨塔（射程 700）与秘术师营地（射程 640）每秒自动攻击射程内最近怪物，两者射程均可覆盖城堡整圈；主角在自身 300 射程内按角色表攻击力自动攻击最近怪物（暴击造成 200% 伤害，攻击间隔受急速缩短）。击杀怪物获得金币与经验（经验满则升级，属性来自角色表）；清空一波后按波次表发放木/矿/食/金与经验奖励，进入下一波准备倒计时；通过第 10 波即 `victory`（HUD 显示「守卫成功！」）。顶部 HUD 实时刷新资源、波次进度、主角等级与倒计时。
- **战斗按钮**：点击打开战斗界面 `102 fight_view`（当前为占位，后续接入 `FSimulator + FightStage`）；打开期间主界面隐藏、主界面更新暂停，关闭后恢复。
- **数值体系（参考《魔兽世界》）**：
  - 1 耐力 = 10 生命；护甲减伤 `DR = armor / (armor + 85 × 攻击者等级 + 400)`，上限 75%；暴击 200% 伤害；急速 `攻击间隔 = 1.2 / (1 + 急速/100)`；
  - 4 张表：`C-角色升级[hero]`（10 级）、`B-建筑升级[building]`（7 建筑 × 5 级，费用约 1.6 倍/级递增、属性约 1.4~1.5 倍/级递增）、`G-怪物[monster]`（史莱姆 → 野猪 → 暗影狼 → 兽人步兵 → BOSS 巨魔首领）、`G-出怪波次[wave]`（10 波，威胁值 420 → 11135 逐波平滑递增，四个出怪口均被使用）；
  - 平衡验证（新地图布局与射程）：不升级策略第 5 波失守；自动升级策略可通关 10 波（约 4.4 分钟，城堡剩余 2154/4200，英雄满级 Lv10，击杀 142）。
- **验证**：`sim/home-verify.ts` 共 95 项断言、`sim/balance-verify.ts` 共 40 项断言全部通过；Cocos 预览（浏览器预览 + 临时 mock 登录服 8081）实机验证：新地图 + C1779 建筑/主角/怪物显示正常（建筑落在六块空地、漩涡叠加在四座石拱门、英雄 idle↔run 切换、蓝色史莱姆 Spine 带血条沿土路行进）、摇杆拖动与镜头滚动、倒计时归零进入入侵、清空波次进入下一波与升级；先请求 `/api/client/config` → 登录 → 主界面就绪全链路无报错，控制台无警告。

### 6. 登录 / 平台能力（JavaGameService）

SDK 位于 `extensions/catstar-sdk/assets`（作为 Cocos 扩展由 `extensions/catstar-sdk/package.json` 声明 `asset-db.mount ./assets`，编辑器打开后挂载为 `db://catstar-sdk/*`；业务脚本用相对路径引入，例如 `assets/script/Main.ts` 中 `import { sdk } from "../../extensions/catstar-sdk/assets"`）。设计参考 card_client 的 `extensions/bigbluesdk`（`PEApi` 定义统一能力 + `H5Api` / `WeChatGameApi` 等子类实现 + `BigBlueSdk` 按环境装配），协议对齐开源服务端 [JavaGameService](https://github.com/cheliosx/JavaGameService)。

**整体结构**

```
IPlatformApi（抽象接口：login / pay / preloadRewardedVideoAd / showRewardedVideoAd / reportEvent / me / refresh / logout ...）
   ▲
PlatformApi（抽象基类：统一实现配置、会话、签名接口；login() 模板方法 = 先取 /api/client/config → performLogin()）
   ├─ H5Api             测试环境 / Web：弹出账号密码登录界面；充值、看广告为联调模拟实现
   ├─ WeChatGameApi     微信小游戏：wx.login code → /api/auth/login/wechat；wx 激励视频；wx 埋点
   └─ DouyinGameApi     抖音小游戏：tt.login code → /api/auth/login/douyin；tt 激励视频；tt 埋点
   ▲
Sdk（Cocos 入口）：根据当前环境 new 出对应平台实例，对外只暴露统一接口；全局单例 sdk
```

**登录流程**

1. 先请求 `POST /api/client/config`（携带 `channel` / `platform` / `appVersion` / `deviceId`，可选 `promoCode` / `promoChannel`），拿到 `serverDomain` 与 `config`。
   `serverDomain` 非空时，后续登录/认证请求自动切换到该域名；为空则回退起始登录服地址（默认 `http://127.0.0.1:8081`，可用 `bootstrapUrl` 或 `resolveBaseUrl` 覆盖）。
2. `Sdk` 按当前环境选择平台实例（均实现 `IPlatformApi`）：
   | 当前环境 | 平台实例 | 登录方式 | 登录接口 |
   | --- | --- | --- | --- |
   | 测试环境（`DEV`：编辑器/浏览器预览、调试包） | `H5Api` | 弹出账号密码登录界面 `LoginPanel` | `POST /api/auth/login/password`、`POST /api/auth/register` |
   | 微信小游戏构建 | `WeChatGameApi` | `wx.login` 取 code 后登录 | `POST /api/auth/login/wechat` |
   | 抖音小游戏构建 | `DouyinGameApi` | `tt.login` 取 code 后登录 | `POST /api/auth/login/douyin` |
   | 其他（Web / 桌面等非小游戏） | `H5Api` | 账号密码登录界面 | 同测试环境 |
3. 登录成功保存会话（`accessId` / `secret` / `expiresAt` 等）到 `sys.localStorage`；后续需要登录态的接口（`/api/auth/me`、`/api/auth/refresh`、`/api/auth/logout`）自动附加 `X-Access-Id` / `X-Timestamp` / `X-Nonce` / `X-Sign`（HMAC-SHA256）签名头。

**平台能力实现差异**

| 接口 | H5Api（测试/Web） | WeChatGameApi | DouyinGameApi |
| --- | --- | --- | --- |
| `login()` | 取配置后弹账号密码界面 | 取配置后 `wx.login` → 微信登录 | 取配置后 `tt.login` → 抖音登录 |
| `pay(order)` | 校验订单后返回模拟成功（`simulated: true`） | 占位：返回 `CLIENT_NOT_SUPPORTED`，待接入米大师支付 | 占位：返回 `CLIENT_NOT_SUPPORTED`，待接入抖音支付 |
| `preloadRewardedVideoAd()` / `showRewardedVideoAd()` | 模拟看完广告成功（`AdPlayState.success`、`simulated: true`） | `wx.createRewardedVideoAd`，`onClose` 判断 `isEnded` | `tt.createRewardedVideoAd`，`onClose` 判断 `isEnded` |
| `reportEvent(event, data)` | 调试日志 | `wx.reportEvent` | `tt.reportAnalytics` |
| 广告位 id | 不需要 | 构造参数 `rewardedVideoAdUnitId` 或启动配置 `wechatRewardedVideoAdUnitId` / `rewardedVideoAdUnitId` | 构造参数 `rewardedVideoAdUnitId` 或启动配置 `douyinRewardedVideoAdUnitId` / `rewardedVideoAdUnitId` |

**使用示例**（场景中需有 Canvas，登录界面挂在 Canvas 下）

```ts
import { sdk, ErrorCode, AdPlayState } from "../../extensions/catstar-sdk/assets";

const result = await sdk.login();   // ① 取配置 → ② 平台登录（测试环境弹出账号密码界面）
if (result.code === ErrorCode.SUCCESS) {
    const session = sdk.session;    // accountId / accessId / secret / nickname / expiresAt ...
    console.log("登录成功", session.nickname);
} else {
    console.warn("登录失败", result.code, result.message);
}

// 充值（H5 测试环境为模拟成功）
const payResult = await sdk.pay({ orderId: "ORDER_001", productId: "gem_60", productName: "60钻石", amount: 600 });

// 看广告：完整看完（data.state === AdPlayState.success）才发奖励
const adResult = await sdk.showRewardedVideoAd();
if (adResult.code === ErrorCode.SUCCESS && adResult.data.state === AdPlayState.success) {
    // 发放奖励...
}

// 其他常用能力
const me = await sdk.me();          // 签名接口：当前账号
await sdk.refresh();                // 轮换 accessId / secret
await sdk.logout();                 // 注销并清理本地会话
sdk.getConfigValue("enableShare");  // 读取 /api/client/config 下发的 K-V 配置
sdk.reportEvent("enter_game", {});  // 埋点
```

自定义地址 / 平台依赖：

```ts
import { Sdk } from "../../extensions/catstar-sdk/assets";
const customSdk = new Sdk({
    bootstrapUrl: "http://192.168.1.10:8081",
    forceMode: "password",            // 可强制指定 password / wechat_mini / douyin_mini
    rewardedVideoAdUnitId: "adunit-xxx",
});
customSdk.api; // 当前平台实例（H5Api / WeChatGameApi / DouyinGameApi）
```

**测试环境说明**

- **配置下发地址决定后续接口域名**：`/api/client/config` 返回的 `serverDomain` 会被 SDK 作为后续登录/签名接口的 baseUrl（`serverDomain` 为空时才回退起始地址 `bootstrapUrl`）。本地联调请把数据库 `t_client_config_rule` 默认规则的 `server_domain` 改为 `http://127.0.0.1:8081`（管理后台「客户端配置」页面或 SQL 均可；真机/局域网联调改为对应局域网地址），迁移脚本 `V4__client_config.sql` 中的 `https://game.example.com` 只是占位示例；修改后登录服实时生效，无需重启。
- 账号密码界面支持登录与注册（注册要求账号 4-32 位字母/数字/下划线、密码 6-32 位），错误信息展示服务端返回的 `message`（如 `账号或密码错误`、`用户名已存在`、`尝试次数过多，请稍后再试`）。
- 登录与平台实现可脱离 Cocos 运行：`PlatformApi` 子类支持注入 `transport`、`storage`、`now`、`requestWechatCode` / `requestDouyinCode`、`showPasswordLogin`，`sim/sdk-verify.ts` 用本地假 JavaGameService 服务分别实例化 `H5Api` / `WeChatGameApi` / `DouyinGameApi` 完成验证。
- **浏览器预览 CORS**：`login-server` 的 `LoginWebConfig` 与 `game-server` 的 `GameWebConfig` 已实现 `WebMvcConfigurer#addCorsMappings`，对 `/api/**` 放开跨域（预检 OPTIONS 返回 `Access-Control-Allow-Origin`），默认允许 `http://localhost:[*]`、`http://127.0.0.1:[*]` 与 `localhost/127.0.0.1:7456`（Cocos 浏览器预览）；可通过 `game.cors.allowed-origin-patterns` 配置项或环境变量收紧/扩展为正式 H5 域名。修改服务端配置后需重启对应服务（如重新 F5 启动 login-server）才能生效；使用 Cocos 原生模拟器或小游戏真机不受此限制。

### 7. 调试 Java 服务器（VS Code）

根目录 `.vscode/` 已配置好 `server/`（JavaGameService）的调试入口（参考 `server/.vscode` 改写路径，`cwd` 统一指向 `${workspaceFolder}/server`）：

- `launch.json`：
  - 单独调试：登录服 LoginServer（8081，含 `dev` 允许 mock 登录）、游戏服 GameServer（8082）、推送服 PushServer（8083 / 8093）、后台 AdminServer（8084）、当前打开 Java 文件
  - 复合：`调试：一键启动全部服务（数据库已初始化）`
  - Admin Web：自动启动 Vite + Chrome / 手动 Vite 的 Chrome / Edge
- `settings.json`：Maven 自动导入、UTF-8 控制台 `vmArgs`（防止 Windows 中文乱码）、PowerShell UTF-8 终端
- `tasks.json`：`admin-web: vite dev`（`cwd` = `server/admin-web`）

使用方式：

1. **推荐**：用 VS Code 打开根目录的 `catstar.code-workspace`（双根工作区：`catstar` + `server`，会自动导入 `server/` 下的 Maven 模块）；安装 Extension Pack for Java 后在「运行和调试」选择上述配置即可 F5 启动。
2. 若直接打开 `e:/catstar` 单根目录，`server/` 位于子目录中，Java 扩展可能不会自动导入模块，点调试会提示 `The project 'login-server' is not a valid java project`；此时在命令面板执行一次 `Java: Import Java Projects in Workspace`（或改用上面的工作区文件打开）即可。
3. `admin-web` 调试前需在 `server/admin-web` 执行 `npm install`。`server/pom.xml` 要求 JDK 21，本机 `JAVA_HOME` 已指向 Corretto 21。

---

## 技术要点

- **逻辑与显示分离**：`fight/core/**` 零 `cc` 依赖、零 excel 依赖；`fight/view/**` 只读逻辑字段并调用 `sim.update(dt)`。逻辑事件（`ADD/REMOVE/DAMAGE/DEAD/ATTACK`）只做数据通知。
- **AI 状态机**：参考 card_client 范式 —— `StateMachine` + `State` + `FStateArgs` 类型表 + `FAI`。状态：`IDLE / MOVE / ATTACK / HIT / STUN / DEAD`；单位行为差异由 `UnitStats` 数据字段表达（`canChase`、`alertRange`、`moveGoal` 等），不再堆 if/else、不再按种类写 AI 子类。
- **核心保真**：AStar、RVO2 算法逻辑未改；`Vec2.length()` 保留旧实现 5 位小数口径；`GridMap` 保留旧 `FMap` 的网格换算、寻路缓存、同帧限流与建筑占位语义。
- **场景管理**：界面开关全部走功能模块表 `G_功能模块[function]` 的 id → `path` 映射，`ViewManage` / `ViewObject` 与 card_client 同构；新增界面只需加表行 + 放 `assets/resources` 预制体 + 登记 `RFunctionId`。
- **已知备注**：旧 `FMap.addObstacle` 只更新建筑占位图、不更新 `aStar`（城墙不阻挡寻路）；本仓库保持原行为，若玩法需要城墙阻挡怪物寻路，再同步 `aStar.updateObstacle`。

---

## 致谢 / 第三方

- 表格导出工具：[cheliosx/ExcelToGame](https://github.com/cheliosx/ExcelToGame)（submodule，MIT）
- 战斗手感与 AI 分层范式参考：card_client（内部工程）

## License

MIT（见 [LICENSE](LICENSE)）
