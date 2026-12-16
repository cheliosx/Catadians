import { Node, sys } from "cc";
import { DEV } from "cc/env";
import {
    AdResult,
    ApiResult,
    ClientConfigResponse,
    DEFAULT_APP_VERSION,
    DEFAULT_LOGIN_SERVER_URL,
    getOrCreateDeviceId,
    HttpTransport,
    KeyValueStorage,
    LoginApi,
    LoginMode,
    LoginResponse,
    MeResponse,
    PayOrder,
    PayResult,
    PlatformApi,
    resolveLoginMode,
    resolvePlatformName,
    XhrTransport,
} from "./core";
import { DouyinGameApi } from "./platform/DouyinGameApi";
import { H5Api } from "./platform/H5Api";
import { WeChatGameApi } from "./platform/WeChatGameApi";
import { LoginPanel } from "./view/LoginPanel";

export interface SdkOptions {
    /** 起始登录服地址（仅用于请求 /api/client/config），默认 http://127.0.0.1:8081 */
    bootstrapUrl?: string;
    appVersion?: string;
    promoCode?: string;
    promoChannel?: string;
    /** 强制指定登录方式，不传则按当前环境自动判断 */
    forceMode?: LoginMode | null;
    /** 单次请求超时（毫秒），默认 10000 */
    timeoutMs?: number;
    /** 登录界面挂载节点，默认取当前场景 Canvas */
    uiParent?: Node | null;
    /** 自定义：配置返回后决定后续接口的 baseUrl（默认 serverDomain 非空则使用它） */
    resolveBaseUrl?: (config: ClientConfigResponse, bootstrapUrl: string) => string;
    /** 自定义传输/存储/时钟（测试用），默认 XhrTransport / sys.localStorage / Date.now */
    transport?: HttpTransport;
    storage?: KeyValueStorage;
    now?: () => number;
    /** 小游戏授权 code 获取（默认走 wx.login / tt.login，测试或自定义包装时可注入） */
    requestWechatCode?: () => Promise<{ code: string }>;
    requestDouyinCode?: () => Promise<{ code: string; anonymousCode?: string }>;
    /** 激励视频广告位 id（缺省读启动配置 rewardedVideoAdUnitId / 平台专属 key） */
    rewardedVideoAdUnitId?: string;
}

/**
 * 猫星人平台 SDK 入口（Cocos 侧装配层，参考 bigbluesdk 的 BigBlueSdk + PEApi 结构）：
 * - 根据当前运行环境创建不同的平台实现实例（均实现 PlatformApi 抽象接口）：
 *     · 测试环境 / Web：H5Api（弹出账号密码登录界面，充值/看广告为联调模拟实现）
 *     · 微信小游戏：WeChatGameApi（wx.login / wx 激励视频 / wx 埋点）
 *     · 抖音小游戏：DouyinGameApi（tt.login / tt 激励视频 / tt 埋点）
 * - 对外只暴露统一接口：login / pay / showRewardedVideoAd / preloadRewardedVideoAd / me / refresh / logout 等。
 *
 * 用法：
 *   const result = await sdk.login();       // ① 请求 /api/client/config → ② 按平台登录（测试环境弹账号密码界面）
 *   if (result.code === ErrorCode.SUCCESS) { ... }
 *   const ad = await sdk.showRewardedVideoAd();
 *   if (ad.code === ErrorCode.SUCCESS && ad.data.state === AdPlayState.success) { ...发放奖励... }
 */
export class Sdk {
    public readonly mode: LoginMode;
    /** 当前平台实现实例（H5Api / WeChatGameApi / DouyinGameApi） */
    public readonly api: PlatformApi;

    private readonly options: SdkOptions;

    constructor(options: SdkOptions = {}) {
        this.options = options;
        const storage = options.storage || sys.localStorage;
        const mode = resolveLoginMode({
            isDev: !!DEV,
            isWechatGame: sys.platform === sys.Platform.WECHAT_GAME,
            isByteDanceMiniGame: sys.platform === sys.Platform.BYTEDANCE_MINI_GAME,
            forceMode: options.forceMode || null,
        });
        this.mode = mode;

        const baseOptions = {
            bootstrapUrl: options.bootstrapUrl || DEFAULT_LOGIN_SERVER_URL,
            platform: resolvePlatformName({ isBrowser: sys.isBrowser, os: sys.os }),
            deviceId: getOrCreateDeviceId(storage),
            transport: options.transport || new XhrTransport(),
            storage,
            appVersion: options.appVersion || DEFAULT_APP_VERSION,
            promoCode: options.promoCode,
            promoChannel: options.promoChannel,
            timeoutMs: options.timeoutMs,
            now: options.now,
            resolveBaseUrl: options.resolveBaseUrl,
        };

        // 按当前环境选择平台实现：不同平台对应不同实现类
        if (mode === "wechat_mini") {
            this.api = new WeChatGameApi({
                ...baseOptions,
                requestWechatCode: options.requestWechatCode,
                rewardedVideoAdUnitId: options.rewardedVideoAdUnitId,
            });
        } else if (mode === "douyin_mini") {
            this.api = new DouyinGameApi({
                ...baseOptions,
                requestDouyinCode: options.requestDouyinCode,
                rewardedVideoAdUnitId: options.rewardedVideoAdUnitId,
            });
        } else {
            this.api = new H5Api({
                ...baseOptions,
                showPasswordLogin: (api, context) => this.showPasswordPanel(api, context.baseUrl),
            });
        }
    }

    private showPasswordPanel(api: LoginApi, baseUrl: string): Promise<ApiResult<LoginResponse>> {
        return LoginPanel.open({
            parent: this.options.uiParent || null,
            serverInfo: () => api.baseUrl || baseUrl,
            onLogin: (username, password) => api.loginPassword(username, password),
            onRegister: (username, password) => api.register(username, password),
        });
    }

    /** 当前登录渠道（password / wechat_mini / douyin_mini） */
    public get channel(): LoginMode {
        return this.mode;
    }

    /** 当前实际使用的服务器地址（配置下发 serverDomain 后会被替换） */
    public get baseUrl(): string {
        return this.api.baseUrl;
    }

    /** /api/client/config 返回的启动配置 */
    public get serverConfig(): ClientConfigResponse | null {
        return this.api.serverConfig;
    }

    /** 当前有效会话（accessId / secret / expiresAt 等），未登录或已过期返回 null */
    public get session(): LoginResponse | null {
        return this.api.session;
    }

    public get isLoggedIn(): boolean {
        return this.api.isLoggedIn;
    }

    public getConfigValue<T = any>(key: string): T | undefined {
        return this.api.getConfigValue<T>(key);
    }

    /** 步骤 1：请求登录服 /api/client/config 获取服务器域名与启动配置 */
    public loadClientConfig(): Promise<ApiResult<ClientConfigResponse>> {
        return this.api.loadClientConfig();
    }

    /** 完整登录流程：先取配置，再按当前平台实现登录（测试环境弹账号密码界面，小游戏走平台授权） */
    public login(): Promise<ApiResult<LoginResponse>> {
        return this.api.login();
    }

    /** 账号密码登录（不弹界面，供自定义 UI 调用） */
    public loginPassword(username: string, password: string): Promise<ApiResult<LoginResponse>> {
        return this.api.loginPassword(username, password);
    }

    /** 账号密码注册并登录 */
    public register(username: string, password: string, nickname?: string): Promise<ApiResult<LoginResponse>> {
        return this.api.register(username, password, nickname);
    }

    /** 已拿到微信 code 时直接登录 */
    public loginWechat(code: string): Promise<ApiResult<LoginResponse>> {
        return this.api.loginWechat(code);
    }

    /** 已拿到抖音 code 时直接登录 */
    public loginDouyin(code: string, anonymousCode?: string): Promise<ApiResult<LoginResponse>> {
        return this.api.loginDouyin(code, anonymousCode);
    }

    public setSession(session: LoginResponse): void {
        this.api.setSession(session);
    }

    public clearSession(): void {
        this.api.clearSession();
    }

    /** 查询当前登录态（签名接口） */
    public me(): Promise<ApiResult<MeResponse>> {
        return this.api.me();
    }

    /** 刷新凭证（签名接口，轮换 accessId / secret） */
    public refresh(): Promise<ApiResult<LoginResponse>> {
        return this.api.refresh();
    }

    /** 注销（签名接口，并清理本地会话） */
    public logout(): Promise<ApiResult<null>> {
        return this.api.logout();
    }

    /** 充值（H5 测试环境模拟成功；小游戏平台待接入真实支付） */
    public pay(order: PayOrder): Promise<ApiResult<PayResult>> {
        return this.api.pay(order);
    }

    /** 预加载激励视频广告 */
    public preloadRewardedVideoAd(): Promise<ApiResult<void>> {
        return this.api.preloadRewardedVideoAd();
    }

    /** 播放激励视频广告（看广告），data.state 为 success 时发放奖励 */
    public showRewardedVideoAd(): Promise<ApiResult<AdResult>> {
        return this.api.showRewardedVideoAd();
    }

    /** 埋点上报 */
    public reportEvent(event: string, data?: Record<string, any>): void {
        this.api.reportEvent(event, data);
    }
}

/** 全局默认平台 SDK 实例（按当前运行环境自动选择 H5Api / WeChatGameApi / DouyinGameApi） */
export const sdk = new Sdk();
