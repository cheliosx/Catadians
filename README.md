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
  excel/                      ExcelToGame 导出的运行时 JSON（生成物，已设为 Asset Bundle：excel）
  resources/                  resources Bundle（界面预制体，功能模块表 path 对应此处相对路径）
    view/
      home/home_view.prefab            主界面占位（HomeView，功能模块 101，单例）
      fight/fight_view.prefab          战斗界面占位（FightView，功能模块 102）
      common/common_tips_view.prefab   通用弹窗占位（TipsView，功能模块 103，顶层浮窗 Spine=1）
  scene/Main.scene            Main 场景（Canvas/Camera + layer0/layer1/layerSys + Loading/ShortLoading + ViewManage + Main）
  script/
    Main.ts                   主场景入口：分辨率适配 → 载入配置 → ViewManage 打开主界面
    excel/                    ExcelToGame 导出的 TS 读取层（生成物，禁手改）
    global/
      G.ts                    全局入口（_G：excel / viewManage / halfWidth / halfHeight）
      R.ts                    资源管理（_R.instantiatePrefab）+ RFunctionId 功能 id 枚举
      ExcelDataEx.ts          从 bundle excel 载入全部 JSON 表格与 zh-Hans 多语言
    view/
      ViewObject.ts           窗口基类（show/close/单例缓存/父界面返回/事件回调）
      ViewManage.ts           窗口管理器（按功能模块表 id 加载、置顶、关闭、缓存单例、加载遮罩）
      LongLoadView.ts         长加载进度条界面（代码构建占位）
      ShortLoadView.ts        短暂加载遮罩（代码构建占位）
      HomeView.ts / FightView.ts / TipsView.ts   占位视图（ViewObject 子类）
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
  sdk-verify.ts               SDK 断言（含本地假 JavaGameService 服务）
  tsconfig.json
tools/
  ExcelToGame/                表格导出工具（git submodule）
  export-excel.mjs            一键导表：xlsx → JSON + TS → assets
server/                       JavaGameService 服务端（git submodule：登录服/游戏服/推送服/运营后台/公共模块）
表格管理/
  数值表/                     策划表格（*.xlsx）
    G_功能模块[function].xlsx  功能模块表（功能模块 / 主界面入口 / 功能预告）
    example[表格示例].xlsx     工具自带样例
settings/                     Cocos Creator 3.8.7 工程设置（设计分辨率 750×1334 竖屏）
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
```

预期：`verify.js` 输出 `PASS 59 / FAIL 0`，覆盖 A*、GridMap、RVO2 避让、状态机全流程（MOVE→ATTACK→DEAD）、眩晕/受击/死亡打断规则、障碍绕行、固定步长帧率无关性、两次运行确定性一致；`sdk-verify.js` 输出 `PASS 148 / FAIL 0`，覆盖 SHA-256/HMAC 与签名头、环境判定、配置下发、H5Api/WeChatGameApi/DouyinGameApi 登录、`me`/`refresh`/`logout` 签名接口、会话持久化、各平台充值/看广告/埋点差异（含假 `wx`/`tt` 的激励视频完成/中断/报错/重试/配置广告位）及各类网络异常。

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

### 4. 场景管理与 Main 场景

参考 card_client 的 `ViewManage` / `ViewObject` 实现，界面由功能模块表 `G_功能模块[function].xlsx` 驱动：

```
启动流程：
  Main.onLoad  → 绑定 _G.viewManage、计算半屏尺寸、按 750×1334 设置适配策略
  Main.start   → ViewManage.startLongLoad() → _G.load()（ExcelDataEx 从 bundle "excel" 载入全部 JSON）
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

**打开方式**：在 Cocos Creator 中打开 `assets/scene/Main.scene` 运行预览，控制台应输出 `[Main] 配置数据载入完成` 与 `[Main] 进入主界面完成: home_view`；主界面可进入战斗界面（102）返回、打开/关闭通用弹窗（103）。

### 5. 登录 / 平台能力（JavaGameService）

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

- 账号密码界面支持登录与注册（注册要求账号 4-32 位字母/数字/下划线、密码 6-32 位），错误信息展示服务端返回的 `message`（如 `账号或密码错误`、`用户名已存在`、`尝试次数过多，请稍后再试`）。
- 登录与平台实现可脱离 Cocos 运行：`PlatformApi` 子类支持注入 `transport`、`storage`、`now`、`requestWechatCode` / `requestDouyinCode`、`showPasswordLogin`，`sim/sdk-verify.ts` 用本地假 JavaGameService 服务分别实例化 `H5Api` / `WeChatGameApi` / `DouyinGameApi` 完成验证。
- **浏览器预览需要登录服开启 CORS**：Cocos 浏览器预览（`localhost:7456`）跨域请求登录服会被浏览器拦截，JavaGameService 的 `login-server` 目前未配置 CORS，需要在其 `LoginWebConfig` 增加 `WebMvcConfigurer#addCorsMappings` 放开 `/api/**`（仅联调环境，生产按实际 H5 域名收敛）；使用 Cocos 原生模拟器或小游戏真机不受此限制。

### 6. 调试 Java 服务器（VS Code）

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
