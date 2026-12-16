import { HttpClient } from "./HttpClient";
import { LoginApi } from "./LoginApi";
import { HttpTransport } from "./HttpTransport";
import {
    ApiResult,
    clientFail,
    ClientConfigRequest,
    ClientConfigResponse,
    ErrorCode,
    LoginMode,
    LoginResponse,
    MeResponse,
} from "./LoginTypes";
import { isSessionValid, KeyValueStorage, SessionStore } from "./SessionStore";

/** 默认客户端版本号（/api/client/config 的 appVersion 字段）。 */
export const DEFAULT_APP_VERSION = "0.1.0";

/** 默认起始登录服地址（只用于请求 /api/client/config，之后以返回的 serverDomain 为准）。 */
export const DEFAULT_LOGIN_SERVER_URL = "http://127.0.0.1:8081";

export interface LoginClientOptions {
    /** 登录渠道（决定 /api/client/config 的 channel 字段与会话 channel） */
    mode: LoginMode;
    /** 起始服务器地址，用于请求 /api/client/config */
    bootstrapUrl: string;
    /** 客户端平台（web / android / ios / ...），用于 /api/client/config 的 platform 字段 */
    platform: string;
    /** 设备标识，用于 /api/client/config 的 deviceId 字段 */
    deviceId: string;
    /** HTTP 传输实现（Cocos 传 XhrTransport，Node 测试传测试实现） */
    transport: HttpTransport;
    /** 会话持久化存储（Cocos 传 sys.localStorage） */
    storage: KeyValueStorage;
    appVersion?: string;
    promoCode?: string;
    promoChannel?: string;
    /** 单次请求超时（毫秒），默认 10000 */
    timeoutMs?: number;
    /** 时钟注入（测试用），默认 Date.now */
    now?: () => number;
    /** 随机串注入（测试用），默认长度 24 的随机十六进制 */
    nonce?: () => string;
    /** 配置返回后决定后续接口使用的 baseUrl；默认 serverDomain 非空时使用它，否则回退 bootstrapUrl */
    resolveBaseUrl?: (config: ClientConfigResponse, bootstrapUrl: string) => string;
}

/**
 * 通用认证客户端（纯 TS，零 Cocos 依赖）：只负责配置拉取、各登录接口调用、会话与签名接口，
 * 不决定"用哪种登录方式"——平台差异由 PlatformApi 的子类实现。
 *
 * - 匿名接口：/api/client/config、/api/auth/login/*、/api/auth/register
 * - 签名接口：/api/auth/me、/api/auth/refresh、/api/auth/logout（使用 accessId + secret 签名）
 */
export class LoginClient {
    public readonly mode: LoginMode;
    public readonly api: LoginApi;

    private readonly store: SessionStore;
    private readonly now: () => number;
    private readonly bootstrapUrl: string;
    private readonly appVersion: string;
    private readonly promoCode: string;
    private readonly promoChannel: string;
    private readonly platform: string;
    private readonly deviceId: string;
    private readonly resolveBaseUrlFn: LoginClientOptions["resolveBaseUrl"];
    private _baseUrl: string;
    private _config: ClientConfigResponse | null = null;
    private _session: LoginResponse | null = null;

    constructor(options: LoginClientOptions) {
        this.mode = options.mode;
        this.now = options.now || (() => Date.now());
        this.bootstrapUrl = HttpClient.normalizeBaseUrl(options.bootstrapUrl) || DEFAULT_LOGIN_SERVER_URL;
        this.appVersion = options.appVersion || DEFAULT_APP_VERSION;
        this.promoCode = options.promoCode || "";
        this.promoChannel = options.promoChannel || "";
        this.platform = options.platform;
        this.deviceId = options.deviceId;
        this.resolveBaseUrlFn = options.resolveBaseUrl;
        this._baseUrl = this.bootstrapUrl;
        this.api = new LoginApi(this.bootstrapUrl, options.transport, options.timeoutMs, this.now);
        this.store = new SessionStore(options.storage);
        this._session = this.store.load(this.now());
    }

    /** 当前实际使用的服务器地址（配置下发 serverDomain 后会被替换） */
    public get baseUrl(): string {
        return this._baseUrl;
    }

    /** /api/client/config 返回的启动配置 */
    public get serverConfig(): ClientConfigResponse | null {
        return this._config;
    }

    /** 当前有效会话（已过期返回 null） */
    public get session(): LoginResponse | null {
        return isSessionValid(this._session, this.now()) ? this._session : null;
    }

    public get isLoggedIn(): boolean {
        return this.session !== null;
    }

    /** 读取启动配置中的 K-V 值 */
    public getConfigValue<T = any>(key: string): T | undefined {
        const config = this._config && this._config.config;
        return config ? (config[key] as T) : undefined;
    }

    /**
     * 请求登录服 /api/client/config 获取服务器域名与启动配置。
     * 成功时更新后续请求使用的 baseUrl（serverDomain 非空则切换，否则保留起始地址）。
     */
    public async loadClientConfig(): Promise<ApiResult<ClientConfigResponse>> {
        const request: ClientConfigRequest = {
            channel: this.mode,
            platform: this.platform,
            appVersion: this.appVersion,
            deviceId: this.deviceId,
        };
        if (this.promoCode) {
            request.promoCode = this.promoCode;
        }
        if (this.promoChannel) {
            request.promoChannel = this.promoChannel;
        }
        const result = await this.api.getClientConfig(request);
        if (result.code === ErrorCode.SUCCESS && result.data) {
            this._config = result.data;
            const resolved = this.resolveBaseUrlFn
                ? this.resolveBaseUrlFn(result.data, this.bootstrapUrl)
                : (result.data.serverDomain || this.bootstrapUrl);
            const baseUrl = HttpClient.normalizeBaseUrl(resolved) || this.bootstrapUrl;
            this._baseUrl = baseUrl;
            this.api.setBaseUrl(baseUrl);
        }
        return result;
    }

    /** 账号密码登录：POST /api/auth/login/password，成功自动保存会话 */
    public async loginPassword(username: string, password: string): Promise<ApiResult<LoginResponse>> {
        return this.applyLoginResult(await this.api.loginPassword(username, password));
    }

    /** 账号密码注册并登录：POST /api/auth/register，成功自动保存会话 */
    public async register(username: string, password: string, nickname?: string): Promise<ApiResult<LoginResponse>> {
        return this.applyLoginResult(await this.api.register(username, password, nickname));
    }

    /** 微信 code 登录：POST /api/auth/login/wechat，成功自动保存会话 */
    public async loginWechat(code: string): Promise<ApiResult<LoginResponse>> {
        return this.applyLoginResult(await this.api.loginWechat(code));
    }

    /** 抖音 code 登录：POST /api/auth/login/douyin，成功自动保存会话 */
    public async loginDouyin(code: string, anonymousCode?: string): Promise<ApiResult<LoginResponse>> {
        const extra = anonymousCode ? { anonymousCode } : undefined;
        return this.applyLoginResult(await this.api.loginDouyin(code, extra));
    }

    public setSession(session: LoginResponse): void {
        this._session = session;
        this.store.save(session);
    }

    public clearSession(): void {
        this._session = null;
        this.store.clear();
    }

    /** 查询当前登录态（签名接口）：GET /api/auth/me */
    public async me(): Promise<ApiResult<MeResponse>> {
        const session = this.session;
        if (!session) {
            return clientFail<MeResponse>(ErrorCode.CLIENT_NOT_LOGGED_IN, "尚未登录");
        }
        return this.api.me(session);
    }

    /** 刷新凭证（签名接口）：POST /api/auth/refresh，成功后旧凭证立即被新凭证替换并保存 */
    public async refresh(): Promise<ApiResult<LoginResponse>> {
        const session = this.session;
        if (!session) {
            return clientFail<LoginResponse>(ErrorCode.CLIENT_NOT_LOGGED_IN, "尚未登录");
        }
        return this.applyLoginResult(await this.api.refresh(session));
    }

    /** 注销（签名接口）：POST /api/auth/logout，同时清理本地会话 */
    public async logout(): Promise<ApiResult<null>> {
        const session = this.session;
        this.clearSession();
        if (!session) {
            return { code: ErrorCode.SUCCESS, message: "ok", data: null, timestamp: this.now() };
        }
        return this.api.logout(session);
    }

    /** 登录 / 注册接口返回成功时保存会话并返回原结果 */
    public applyLoginResult(result: ApiResult<LoginResponse>): ApiResult<LoginResponse> {
        if (result && result.code === ErrorCode.SUCCESS && result.data) {
            this.setSession(result.data);
        }
        return result;
    }
}
