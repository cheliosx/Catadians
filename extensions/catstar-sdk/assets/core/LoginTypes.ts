/**
 * 登录模块协议类型与错误码（对齐 JavaGameService 登录服）。
 * 纯 TS，零 Cocos 依赖，可在 Node 仿真测试中直接引用。
 */

/** 统一响应体，对应服务端 ApiResult<T>：HTTP 状态码固定 200，业务结果由 code 表达。 */
export interface ApiResult<T> {
    code: number;
    message: string;
    data: T;
    timestamp: number;
}

/** 服务端业务错误码（登录相关，完整定义见 JavaGameService ErrorCode）。 */
export enum ErrorCode {
    SUCCESS = 0,
    PARAM_INVALID = 40000,
    CHANNEL_NOT_SUPPORTED = 40001,
    THIRD_PARTY_LOGIN_FAILED = 40002,
    PASSWORD_INVALID = 40003,
    USERNAME_EXISTS = 40004,
    UNAUTHORIZED = 40100,
    TOKEN_EXPIRED = 40101,
    SIGN_INVALID = 40102,
    SIGN_EXPIRED = 40103,
    SIGN_REPLAYED = 40104,
    ACCOUNT_BANNED = 40300,
    ACCOUNT_DISABLED = 40301,
    LOGIN_RATE_LIMITED = 42900,
    SYSTEM_ERROR = 50000,

    /** 以下为客户端本地错误码（服务端不会返回） */
    CLIENT_NETWORK_ERROR = -1,
    CLIENT_TIMEOUT = -2,
    CLIENT_BAD_RESPONSE = -3,
    CLIENT_NO_CANVAS = -4,
    CLIENT_NOT_LOGGED_IN = -5,
    CLIENT_CANCELLED = -6,
    /** 当前平台不支持该能力（或未配置，如缺少广告位 / 登录界面） */
    CLIENT_NOT_SUPPORTED = -7,
    /** 激励视频广告播放 / 加载失败 */
    CLIENT_AD_ERROR = -8,
    /** 已有广告正在播放，勿并发调用 */
    CLIENT_AD_BUSY = -9,
}

/** 激励视频广告播放结果状态（对齐 bigbluesdk AdPlayState）。 */
export enum AdPlayState {
    /** 完整看完，可发放奖励 */
    success = 0,
    /** 中途退出，不发放奖励 */
    fail = 1,
    /** 加载 / 播放出错 */
    error = 2,
}

export interface AdResult {
    state: AdPlayState;
    /** 测试环境模拟看广告时为 true */
    simulated?: boolean;
}

/** 充值订单（金额单位为分）。 */
export interface PayOrder {
    /** 商户订单号 */
    orderId: string;
    /** 商品 id */
    productId: string;
    productName?: string;
    /** 充值金额（分） */
    amount: number;
    /** 透传扩展参数 */
    extra?: Record<string, any>;
}

export interface PayResult {
    orderId: string;
    platform: string;
    /** 测试环境模拟充值时为 true */
    simulated?: boolean;
    raw?: any;
}

/**
 * 登录方式 / 登录渠道 code，与 JavaGameService Channel 一致：
 * - password：账号密码（测试环境 / Web 预览）
 * - wechat_mini：微信小游戏 code 登录
 * - douyin_mini：抖音小游戏 code 登录
 */
export type LoginMode = "password" | "wechat_mini" | "douyin_mini";

/** 客户端启动配置请求，对应 POST /api/client/config（字段均可选，服务端有默认规则兜底）。 */
export interface ClientConfigRequest {
    channel?: string;
    platform?: string;
    promoCode?: string;
    promoChannel?: string;
    appVersion?: string;
    deviceId?: string;
}

/** 客户端启动配置响应：serverDomain 为后续接口使用服务器域名，config 为启动 K-V 配置。 */
export interface ClientConfigResponse {
    serverDomain: string;
    config: Record<string, any>;
}

/**
 * 登录成功响应 / 会话凭证，对应 /api/auth/login/*、/api/auth/register、/api/auth/refresh。
 * secret 只在登录响应返回一次，后续签名请求用 accessId + secret 计算 X-Sign，不再传输 secret。
 */
export interface LoginResponse {
    accountId: string;
    accessId: string;
    secret: string;
    channel: string;
    nickname: string;
    avatar: string;
    /** 登录态过期时间（毫秒时间戳） */
    expiresAt: number;
    newUser: boolean;
}

/** 当前登录态响应，对应 GET /api/auth/me。 */
export interface MeResponse {
    accountId: string;
    accessId: string;
    channel: string;
    nickname: string;
    avatar: string;
    expiresAt: number;
}

export interface PasswordLoginRequest {
    username: string;
    password: string;
}

export interface RegisterRequest {
    username: string;
    password: string;
    nickname?: string;
}

/** 第三方登录请求体（微信 / 抖音共用，按渠道取所需字段）。 */
export interface ThirdLoginRequest {
    code: string;
    anonymousCode?: string;
    nickname?: string;
    avatar?: string;
}

/** 构造客户端本地失败结果（负数码，区别于服务端业务错误码）。 */
export function clientFail<T = any>(code: number, message: string, data: T = null): ApiResult<T> {
    return { code, message, data, timestamp: Date.now() };
}

export function isSuccess<T>(result: ApiResult<T> | null | undefined): boolean {
    return !!result && result.code === ErrorCode.SUCCESS;
}
