import { HttpClient, SessionCredentials } from "./HttpClient";
import { HttpTransport } from "./HttpTransport";
import {
    ApiResult,
    ClientConfigRequest,
    ClientConfigResponse,
    LoginResponse,
    MeResponse,
    PasswordLoginRequest,
    RegisterRequest,
    ThirdLoginRequest,
} from "./LoginTypes";

/**
 * JavaGameService 登录服接口封装（路径与请求体对齐 login-server Controller）。
 *
 * 匿名接口：/api/client/config、/api/auth/login/*、/api/auth/register
 * 签名接口：/api/auth/me、/api/auth/refresh、/api/auth/logout（附带 X-Access-Id 等四个签名头）
 */
export class LoginApi {
    public readonly http: HttpClient;

    constructor(baseUrl: string, transport: HttpTransport, timeoutMs: number = 10000, now?: () => number) {
        this.http = new HttpClient({ baseUrl, transport, timeoutMs, now });
    }

    public get baseUrl(): string {
        return this.http.baseUrl;
    }

    public setBaseUrl(url: string): void {
        this.http.setBaseUrl(url);
    }

    /** 获取客户端启动配置：POST /api/client/config */
    public getClientConfig(request: ClientConfigRequest = {}): Promise<ApiResult<ClientConfigResponse>> {
        return this.http.request<ClientConfigResponse>("POST", "/api/client/config", { body: request });
    }

    /** 账号密码登录：POST /api/auth/login/password */
    public loginPassword(username: string, password: string): Promise<ApiResult<LoginResponse>> {
        const body: PasswordLoginRequest = { username, password };
        return this.http.request<LoginResponse>("POST", "/api/auth/login/password", { body });
    }

    /** 账号密码注册（成功直接返回登录态）：POST /api/auth/register */
    public register(username: string, password: string, nickname?: string): Promise<ApiResult<LoginResponse>> {
        const body: RegisterRequest = { username, password };
        if (nickname) {
            body.nickname = nickname;
        }
        return this.http.request<LoginResponse>("POST", "/api/auth/register", { body });
    }

    /** 微信小游戏登录：POST /api/auth/login/wechat，body { code, ... } */
    public loginWechat(
        code: string,
        extra?: { anonymousCode?: string; nickname?: string; avatar?: string },
    ): Promise<ApiResult<LoginResponse>> {
        const body: ThirdLoginRequest = { code };
        if (extra && extra.anonymousCode) {
            body.anonymousCode = extra.anonymousCode;
        }
        if (extra && extra.nickname) {
            body.nickname = extra.nickname;
        }
        if (extra && extra.avatar) {
            body.avatar = extra.avatar;
        }
        return this.http.request<LoginResponse>("POST", "/api/auth/login/wechat", { body });
    }

    /** 抖音小游戏登录：POST /api/auth/login/douyin，body { code, anonymousCode?, ... } */
    public loginDouyin(
        code: string,
        extra?: { anonymousCode?: string; nickname?: string; avatar?: string },
    ): Promise<ApiResult<LoginResponse>> {
        const body: ThirdLoginRequest = { code };
        if (extra && extra.anonymousCode) {
            body.anonymousCode = extra.anonymousCode;
        }
        if (extra && extra.nickname) {
            body.nickname = extra.nickname;
        }
        if (extra && extra.avatar) {
            body.avatar = extra.avatar;
        }
        return this.http.request<LoginResponse>("POST", "/api/auth/login/douyin", { body });
    }

    /** 查询当前登录态（签名）：GET /api/auth/me */
    public me(session: SessionCredentials, query?: Record<string, string | number | boolean | undefined | null>): Promise<ApiResult<MeResponse>> {
        return this.http.request<MeResponse>("GET", "/api/auth/me", { session, query });
    }

    /** 刷新凭证（签名，旧 accessId/secret 立即失效）：POST /api/auth/refresh */
    public refresh(session: SessionCredentials): Promise<ApiResult<LoginResponse>> {
        return this.http.request<LoginResponse>("POST", "/api/auth/refresh", { body: {}, session });
    }

    /** 注销登录态（签名）：POST /api/auth/logout */
    public logout(session: SessionCredentials): Promise<ApiResult<null>> {
        return this.http.request<null>("POST", "/api/auth/logout", { body: {}, session });
    }
}
