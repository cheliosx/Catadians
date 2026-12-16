/**
 * HTTP 传输抽象与平台实现。
 * 抽象接口便于 Node 仿真测试替换传输层；默认实现用 XMLHttpRequest，
 * 兼容浏览器、Cocos 预览、微信/抖音小游戏（小游戏运行环境提供 XHR）。
 */

export interface HttpRequest {
    method: string;
    url: string;
    headers: Record<string, string>;
    body: string | null;
    timeoutMs: number;
}

export interface HttpResponse {
    status: number;
    text: string;
}

export interface HttpTransport {
    send(request: HttpRequest): Promise<HttpResponse>;
}

export class HttpTransportError extends Error {
    public readonly kind: "timeout" | "network";

    constructor(kind: "timeout" | "network", message: string) {
        super(message);
        this.name = "HttpTransportError";
        this.kind = kind;
    }
}

/**
 * XMLHttpRequest 实现。
 * 统一在 onload / onreadystatechange / 计时器之间做去重，保证只结束一次；
 * 微信小游戏等环境 status=0 视为网络失败，超时同时有 xhr.timeout 与计时器兜底。
 */
export class XhrTransport implements HttpTransport {
    public send(request: HttpRequest): Promise<HttpResponse> {
        return new Promise<HttpResponse>((resolve, reject) => {
            let done = false;
            let timer: any = null;
            let xhr: XMLHttpRequest = null;

            const clearTimer = () => {
                if (timer !== null) {
                    clearTimeout(timer);
                    timer = null;
                }
            };
            const succeed = (response: HttpResponse) => {
                if (done) {
                    return;
                }
                done = true;
                clearTimer();
                resolve(response);
            };
            const fail = (kind: "timeout" | "network", message: string) => {
                if (done) {
                    return;
                }
                done = true;
                clearTimer();
                reject(new HttpTransportError(kind, message));
            };

            try {
                xhr = new XMLHttpRequest();
                xhr.open(request.method, request.url, true);
                for (const key of Object.keys(request.headers)) {
                    xhr.setRequestHeader(key, request.headers[key]);
                }
            } catch (e) {
                fail("network", "创建请求失败");
                return;
            }

            xhr.timeout = request.timeoutMs;
            xhr.ontimeout = () => fail("timeout", "请求超时");
            xhr.onerror = () => fail("network", "网络不可用或域名未配置");

            const onComplete = () => {
                if (done) {
                    return;
                }
                const status = xhr.status;
                if (status === 0) {
                    fail("network", "网络不可用或域名未配置");
                    return;
                }
                succeed({ status, text: xhr.responseText || "" });
            };

            xhr.onload = onComplete;
            xhr.onreadystatechange = () => {
                if (xhr.readyState === 4) {
                    onComplete();
                }
            };

            // 部分原生实现 xhr.timeout 不生效，用计时器保证回调一定会返回
            timer = setTimeout(() => {
                timer = null;
                if (done) {
                    return;
                }
                try {
                    xhr.abort();
                } catch (e) {
                    // 忽略 abort 异常
                }
                fail("timeout", "请求超时");
            }, request.timeoutMs + 500);

            try {
                xhr.send(request.body === null ? undefined : request.body);
            } catch (e) {
                fail("network", "请求发送失败");
            }
        });
    }
}
