import { ApiResult, clientFail, ErrorCode } from "./LoginTypes";
import { buildSignedHeaders, createNonce } from "./Signer";
import { HttpTransport, HttpTransportError } from "./HttpTransport";

/**
 * JSON 请求客户端：拼接 baseUrl、序列化请求体、解析统一响应 ApiResult，
 * 需要登录态的接口自动附加 X-Access-Id / X-Timestamp / X-Nonce / X-Sign 签名头。
 */

export interface SessionCredentials {
    accessId: string;
    secret: string;
}

export interface HttpClientOptions {
    baseUrl: string;
    transport: HttpTransport;
    /** 单次请求超时（毫秒），默认 10000 */
    timeoutMs?: number;
    /** 时钟注入（测试用），默认 Date.now */
    now?: () => number;
    /** 随机串注入（测试用），默认 createNonce */
    nonce?: () => string;
}

export interface RequestOptions {
    /** 查询参数，会拼到 URL 并计入签名路径 */
    query?: Record<string, string | number | boolean | undefined | null>;
    /** 请求体对象；undefined 表示不发送请求体 */
    body?: any;
    /** 传入后附带签名请求头（JavaGameService 签名接口） */
    session?: SessionCredentials | null;
}

export class HttpClient {
    public readonly transport: HttpTransport;
    private readonly timeoutMs: number;
    private readonly now: () => number;
    private readonly nonce: () => string;
    private _baseUrl: string;

    constructor(options: HttpClientOptions) {
        this.transport = options.transport;
        this.timeoutMs = options.timeoutMs === undefined ? 10000 : options.timeoutMs;
        this.now = options.now || (() => Date.now());
        this.nonce = options.nonce || (() => createNonce());
        this._baseUrl = HttpClient.normalizeBaseUrl(options.baseUrl);
    }

    public get baseUrl(): string {
        return this._baseUrl;
    }

    public setBaseUrl(url: string): void {
        this._baseUrl = HttpClient.normalizeBaseUrl(url);
    }

    /** 去掉首尾空白与末尾斜杠；空值返回空串。 */
    public static normalizeBaseUrl(url: string): string {
        if (!url) {
            return "";
        }
        return url.trim().replace(/\/+$/, "");
    }

    /** 拼接查询串；跳过 undefined / null / 空串。 */
    public static toQueryString(query?: Record<string, string | number | boolean | undefined | null>): string {
        if (!query) {
            return "";
        }
        const parts: string[] = [];
        for (const key of Object.keys(query)) {
            const value = query[key];
            if (value === undefined || value === null || value === "") {
                continue;
            }
            parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
        }
        return parts.length > 0 ? `?${parts.join("&")}` : "";
    }

    /**
     * 发送请求并返回统一 ApiResult；网络错误 / 超时 / 响应异常都转换为负数码结果，不抛异常。
     */
    public async request<T>(
        method: "GET" | "POST",
        path: string,
        options: RequestOptions = {},
    ): Promise<ApiResult<T>> {
        if (!this._baseUrl) {
            return clientFail<T>(ErrorCode.CLIENT_NETWORK_ERROR, "服务器地址为空");
        }
        const upperMethod = method.toUpperCase();
        const pathWithQuery = path + HttpClient.toQueryString(options.query);
        const url = this._baseUrl + pathWithQuery;

        const headers: Record<string, string> = {};
        let body: string | null = null;
        if (options.body !== undefined) {
            body = JSON.stringify(options.body);
            headers["Content-Type"] = "application/json";
        }
        if (options.session) {
            const signed = buildSignedHeaders({
                method: upperMethod,
                pathWithQuery,
                accessId: options.session.accessId,
                secret: options.session.secret,
                timestamp: this.now(),
                nonce: this.nonce(),
            });
            for (const key of Object.keys(signed)) {
                headers[key] = signed[key];
            }
        }

        try {
            const response = await this.transport.send({
                method: upperMethod,
                url,
                headers,
                body,
                timeoutMs: this.timeoutMs,
            });
            if (response.status < 200 || response.status >= 300) {
                return clientFail<T>(ErrorCode.CLIENT_NETWORK_ERROR, `服务器返回 HTTP ${response.status}`);
            }
            if (!response.text) {
                return clientFail<T>(ErrorCode.CLIENT_BAD_RESPONSE, "服务器返回为空");
            }
            let parsed: any;
            try {
                parsed = JSON.parse(response.text);
            } catch (e) {
                return clientFail<T>(ErrorCode.CLIENT_BAD_RESPONSE, "响应数据解析失败");
            }
            if (!parsed || typeof parsed.code !== "number") {
                return clientFail<T>(ErrorCode.CLIENT_BAD_RESPONSE, "响应格式错误");
            }
            return {
                code: parsed.code,
                message: typeof parsed.message === "string" ? parsed.message : "",
                data: parsed.data === undefined ? null : parsed.data,
                timestamp: typeof parsed.timestamp === "number" ? parsed.timestamp : this.now(),
            };
        } catch (e) {
            if (e instanceof HttpTransportError && e.kind === "timeout") {
                return clientFail<T>(ErrorCode.CLIENT_TIMEOUT, "连接超时");
            }
            const message = e && (e as any).message ? (e as any).message : "网络错误";
            return clientFail<T>(ErrorCode.CLIENT_NETWORK_ERROR, message);
        }
    }
}
