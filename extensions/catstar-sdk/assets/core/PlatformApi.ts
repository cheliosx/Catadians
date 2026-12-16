import { LoginClient, LoginClientOptions } from "./LoginClient";
import { LoginApi } from "./LoginApi";
import {
    AdResult,
    ApiResult,
    clientFail,
    ClientConfigResponse,
    ErrorCode,
    LoginMode,
    LoginResponse,
    MeResponse,
    PayOrder,
    PayResult,
} from "./LoginTypes";

/**
 * 平台能力抽象接口（参考 bigbluesdk 的 PEApi）：
 * 登录、充值、看广告等能力在此声明，由 H5Api / WeChatGameApi / DouyinGameApi 等平台子类分别实现；
 * Sdk 根据当前运行环境创建对应的平台实例。
 */
export interface IPlatformApi {
    /** 当前平台对应的登录渠道：password / wechat_mini / douyin_mini */
    readonly mode: LoginMode;
    /** 当前实际使用的服务器地址（取到 serverDomain 后切换） */
    readonly baseUrl: string;
    /** 启动配置（/api/client/config 返回） */
    readonly serverConfig: ClientConfigResponse | null;
    /** 当前有效会话（未登录或已过期返回 null） */
    readonly session: LoginResponse | null;
    readonly isLoggedIn: boolean;

    /** 读取启动配置 K-V 值 */
    getConfigValue<T = any>(key: string): T | undefined;
    /** 请求 /api/client/config 获取服务器域名与启动配置 */
    loadClientConfig(): Promise<ApiResult<ClientConfigResponse>>;

    /** 登录：先取服务器配置，再按平台实现登录（测试环境弹账号密码界面 / 小游戏走平台授权 code） */
    login(): Promise<ApiResult<LoginResponse>>;
    /** 账号密码登录（自定义 UI 可直接调用） */
    loginPassword(username: string, password: string): Promise<ApiResult<LoginResponse>>;
    /** 账号密码注册并登录 */
    register(username: string, password: string, nickname?: string): Promise<ApiResult<LoginResponse>>;
    /** 已拿到微信 code 时直接登录 */
    loginWechat(code: string): Promise<ApiResult<LoginResponse>>;
    /** 已拿到抖音 code 时直接登录 */
    loginDouyin(code: string, anonymousCode?: string): Promise<ApiResult<LoginResponse>>;
    setSession(session: LoginResponse): void;
    clearSession(): void;
    /** 查询当前登录态（签名接口） */
    me(): Promise<ApiResult<MeResponse>>;
    /** 刷新凭证（签名接口，轮换 accessId / secret） */
    refresh(): Promise<ApiResult<LoginResponse>>;
    /** 注销（签名接口，并清理本地会话） */
    logout(): Promise<ApiResult<null>>;

    /** 充值：各平台实现不同的支付流程 */
    pay(order: PayOrder): Promise<ApiResult<PayResult>>;
    /** 预加载激励视频广告 */
    preloadRewardedVideoAd(): Promise<ApiResult<void>>;
    /** 播放激励视频广告（看广告），data.state 表示是否完整看完 */
    showRewardedVideoAd(): Promise<ApiResult<AdResult>>;
    /** 埋点上报 */
    reportEvent(event: string, data?: Record<string, any>): void;
}

export type PlatformApiOptions = LoginClientOptions;

/**
 * 平台能力抽象基类：
 * - 统一实现会话、配置、签名接口等公共逻辑（委托 LoginClient）；
 * - login() 模板方法：先请求 /api/client/config，再把平台登录留给子类 performLogin()；
 * - 充值 / 激励视频广告 / 埋点由平台子类按各自 SDK 实现。
 */
export abstract class PlatformApi implements IPlatformApi {
    public readonly client: LoginClient;

    constructor(options: PlatformApiOptions) {
        this.client = new LoginClient(options);
    }

    public get mode(): LoginMode {
        return this.client.mode;
    }

    public get baseUrl(): string {
        return this.client.baseUrl;
    }

    public get serverConfig(): ClientConfigResponse | null {
        return this.client.serverConfig;
    }

    public get session(): LoginResponse | null {
        return this.client.session;
    }

    public get isLoggedIn(): boolean {
        return this.client.isLoggedIn;
    }

    /** 登录接口封装（子类实现登录界面/平台授权时直接调用） */
    protected get loginApi(): LoginApi {
        return this.client.api;
    }

    public getConfigValue<T = any>(key: string): T | undefined {
        return this.client.getConfigValue<T>(key);
    }

    public loadClientConfig(): Promise<ApiResult<ClientConfigResponse>> {
        return this.client.loadClientConfig();
    }

    /**
     * 统一登录流程：先请求服务器配置，再执行平台登录；登录成功保存会话。
     */
    public async login(): Promise<ApiResult<LoginResponse>> {
        const configResult = await this.loadClientConfig();
        if (configResult.code !== ErrorCode.SUCCESS) {
            return clientFail<LoginResponse>(
                configResult.code,
                `获取服务器配置失败: ${configResult.message || "未知错误"}`,
            );
        }
        let result: ApiResult<LoginResponse>;
        try {
            result = await this.performLogin();
        } catch (e) {
            const message = e && (e as any).message ? String((e as any).message) : String(e || "未知错误");
            return clientFail<LoginResponse>(ErrorCode.CLIENT_NETWORK_ERROR, `登录异常: ${message}`);
        }
        return this.client.applyLoginResult(result);
    }

    /** 平台登录实现：此时服务器配置已就绪，子类决定用授权 code / 登录界面等方式登录 */
    protected abstract performLogin(): Promise<ApiResult<LoginResponse>>;

    public loginPassword(username: string, password: string): Promise<ApiResult<LoginResponse>> {
        return this.client.loginPassword(username, password);
    }

    public register(username: string, password: string, nickname?: string): Promise<ApiResult<LoginResponse>> {
        return this.client.register(username, password, nickname);
    }

    public loginWechat(code: string): Promise<ApiResult<LoginResponse>> {
        return this.client.loginWechat(code);
    }

    public loginDouyin(code: string, anonymousCode?: string): Promise<ApiResult<LoginResponse>> {
        return this.client.loginDouyin(code, anonymousCode);
    }

    public setSession(session: LoginResponse): void {
        this.client.setSession(session);
    }

    public clearSession(): void {
        this.client.clearSession();
    }

    public me(): Promise<ApiResult<MeResponse>> {
        return this.client.me();
    }

    public refresh(): Promise<ApiResult<LoginResponse>> {
        return this.client.refresh();
    }

    public logout(): Promise<ApiResult<null>> {
        return this.client.logout();
    }

    /** 充值：平台子类实现 */
    public abstract pay(order: PayOrder): Promise<ApiResult<PayResult>>;

    /** 预加载激励视频广告：平台子类实现 */
    public abstract preloadRewardedVideoAd(): Promise<ApiResult<void>>;

    /** 看广告（激励视频）：平台子类实现 */
    public abstract showRewardedVideoAd(): Promise<ApiResult<AdResult>>;

    /** 埋点上报：平台子类实现 */
    public abstract reportEvent(event: string, data?: Record<string, any>): void;
}
