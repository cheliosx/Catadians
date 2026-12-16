/**
 * SDK 模块仿真验证（纯 Node，不依赖 Cocos）。
 * 启动一个本地 HTTP 假服务模拟 JavaGameService 登录服（响应结构、错误码、HMAC 签名校验均按服务端实现复刻），
 * 验证客户端 core 层的签名算法、配置下发、各环境登录流程、会话持久化与错误处理。
 *
 * 运行：
 *   tsc -p sim/tsconfig.json && node sim/dist/sim/sdk-verify.js
 */
import {
    AdPlayState,
    buildCanonical,
    buildSignedHeaders,
    ClientConfigResponse,
    createNonce,
    DEFAULT_APP_VERSION,
    DEFAULT_LOGIN_SERVER_URL,
    ErrorCode,
    getOrCreateDeviceId,
    hmacSha256Hex,
    HttpClient,
    HttpRequest,
    HttpResponse,
    HttpTransport,
    HttpTransportError,
    isMiniGameMode,
    KeyValueStorage,
    LoginApi,
    LoginMode,
    LoginResponse,
    parseSession,
    resolveLoginMode,
    resolvePlatformName,
    SessionStore,
    sha256Hex,
    SESSION_STORAGE_KEY,
} from "../extensions/catstar-sdk/assets/core";
import { H5Api } from "../extensions/catstar-sdk/assets/platform/H5Api";
import { WeChatGameApi } from "../extensions/catstar-sdk/assets/platform/WeChatGameApi";
import { DouyinGameApi } from "../extensions/catstar-sdk/assets/platform/DouyinGameApi";

declare const require: any;
declare const process: any;
declare const Buffer: any;

const nodeHttp = require("http");
const nodeCrypto = require("crypto");

let passCount = 0;
let failCount = 0;

function section(title: string): void {
    console.log(`\n=== ${title} ===`);
}

function check(cond: boolean, msg: string, detail?: any): void {
    if (cond) {
        passCount++;
        console.log(`  [PASS] ${msg}`);
    } else {
        failCount++;
        console.log(`  [FAIL] ${msg}`, detail === undefined ? "" : detail);
    }
}

// ---------------------------------------------------------------------------
// 测试基础设施
// ---------------------------------------------------------------------------

class MemoryStorage implements KeyValueStorage {
    private map = new Map<string, string>();

    getItem(key: string): string | null {
        return this.map.has(key) ? this.map.get(key) : null;
    }

    setItem(key: string, value: string): void {
        this.map.set(key, value);
    }

    removeItem(key: string): void {
        this.map.delete(key);
    }
}

/** Node 侧 HttpTransport 实现（Cocos 侧默认用 XhrTransport）。 */
class NodeHttpTransport implements HttpTransport {
    send(request: HttpRequest): Promise<HttpResponse> {
        return new Promise<HttpResponse>((resolve, reject) => {
            let settled = false;
            const url = new URL(request.url);
            const headers: Record<string, any> = Object.assign({}, request.headers);
            if (request.body !== null) {
                headers["Content-Length"] = Buffer.byteLength(request.body);
            }
            const req = nodeHttp.request(
                {
                    hostname: url.hostname,
                    port: url.port,
                    path: url.pathname + url.search,
                    method: request.method,
                    headers,
                },
                (res: any) => {
                    const chunks: any[] = [];
                    res.on("data", (chunk: any) => chunks.push(chunk));
                    res.on("end", () => {
                        if (settled) {
                            return;
                        }
                        settled = true;
                        resolve({ status: res.statusCode, text: Buffer.concat(chunks).toString("utf8") });
                    });
                },
            );
            const timer = setTimeout(() => {
                if (settled) {
                    return;
                }
                settled = true;
                req.destroy();
                reject(new HttpTransportError("timeout", "请求超时"));
            }, request.timeoutMs);
            req.on("error", (err: any) => {
                if (settled) {
                    return;
                }
                settled = true;
                clearTimeout(timer);
                reject(new HttpTransportError("network", err && err.message ? err.message : "network error"));
            });
            req.on("response", () => {
                clearTimeout(timer);
            });
            if (request.body !== null) {
                req.write(request.body);
            }
            req.end();
        });
    }
}

interface RecordedRequest {
    method: string;
    url: string;
    headers: Record<string, any>;
    body: any;
}

interface FakeAccount {
    accountId: string;
    username: string;
    password: string;
    nickname: string;
    channel: string;
}

interface FakeToken {
    accountId: string;
    secret: string;
    expiresAt: number;
    channel: string;
    nickname: string;
}

/** 模拟 JavaGameService 登录服的内存实现（响应结构 / 错误码 / 签名校验对齐服务端源码）。 */
class FakeGameService {
    public port = 0;
    public requests: RecordedRequest[] = [];
    public accounts: Map<string, FakeAccount> = new Map();
    public tokens: Map<string, FakeToken> = new Map();
    public nonces: Set<string> = new Set();
    public accountsById: Map<string, FakeAccount> = new Map();
    public wxAccounts: Map<string, FakeAccount> = new Map();
    public nextAccountId = 1;
    public nextSeq = 1;

    public serverDomain = "";
    public failConfig = false;
    public delayMs = 0;
    public httpStatusOverride = 0;
    public rawBodyOverride: string | null = null;
    public configConfig: Record<string, any> = {
        customerServiceUrl: "https://game.example.com/support",
        enableShare: true,
        maxRetry: 3,
    };

    private server: any = null;

    public async start(): Promise<void> {
        await new Promise<void>((resolve) => {
            this.server = nodeHttp.createServer((req: any, res: any) => this.handle(req, res));
            this.server.listen(0, "127.0.0.1", () => {
                this.port = this.server.address().port;
                resolve();
            });
        });
        this.serverDomain = `http://127.0.0.1:${this.port}/`;
    }

    public async stop(): Promise<void> {
        if (!this.server) {
            return;
        }
        await new Promise<void>((resolve) => {
            this.server.close(() => resolve());
        });
        this.server = null;
    }

    public get origin(): string {
        return `http://127.0.0.1:${this.port}`;
    }

    public reset(): void {
        this.requests = [];
        this.failConfig = false;
        this.delayMs = 0;
        this.httpStatusOverride = 0;
        this.rawBodyOverride = null;
        this.serverDomain = `http://127.0.0.1:${this.port}/`;
    }

    public lastRequestByPath(path: string): RecordedRequest | null {
        for (let i = this.requests.length - 1; i >= 0; i--) {
            if (this.requests[i].url === path) {
                return this.requests[i];
            }
        }
        return null;
    }

    private ok(data: any): any {
        return { code: 0, message: "ok", data: data === undefined ? null : data, timestamp: Date.now() };
    }

    private fail(code: number, message: string): any {
        return { code, message, data: null, timestamp: Date.now() };
    }

    private issueToken(account: FakeAccount): LoginResponse {
        const accessId = `acc_${account.accountId}_${this.nextSeq++}`;
        const secret = nodeCrypto.createHash("sha256").update(`secret:${accessId}`).digest("hex");
        const expiresAt = Date.now() + 7 * 24 * 3600 * 1000;
        this.tokens.set(accessId, {
            accountId: account.accountId,
            secret,
            expiresAt,
            channel: account.channel,
            nickname: account.nickname,
        });
        return {
            accountId: account.accountId,
            accessId,
            secret,
            channel: account.channel,
            nickname: account.nickname,
            avatar: "",
            expiresAt,
            newUser: false,
        };
    }

    private verifySigned(req: any): { ok: boolean; code: number; token?: FakeToken } {
        const accessId = req.headers["x-access-id"];
        const timestampText = req.headers["x-timestamp"];
        const nonce = req.headers["x-nonce"];
        const sign = req.headers["x-sign"];
        if (!accessId || !timestampText || !nonce || !sign) {
            return { ok: false, code: ErrorCode.UNAUTHORIZED };
        }
        const timestamp = Number(timestampText);
        if (!isFinite(timestamp)) {
            return { ok: false, code: ErrorCode.SIGN_INVALID };
        }
        if (nonce.length < 8 || nonce.length > 64) {
            return { ok: false, code: ErrorCode.SIGN_INVALID };
        }
        if (Math.abs(Date.now() - timestamp) > 5 * 60 * 1000) {
            return { ok: false, code: ErrorCode.SIGN_EXPIRED };
        }
        const token = this.tokens.get(accessId);
        if (!token) {
            return { ok: false, code: ErrorCode.TOKEN_EXPIRED };
        }
        const canonical = `${req.method.toUpperCase()}\n${req.url}\n${accessId}\n${timestampText}\n${nonce}`;
        const expected = nodeCrypto.createHmac("sha256", token.secret).update(canonical).digest("hex");
        if (expected !== sign) {
            return { ok: false, code: ErrorCode.SIGN_INVALID };
        }
        const replayKey = `${accessId}:${nonce}`;
        if (this.nonces.has(replayKey)) {
            return { ok: false, code: ErrorCode.SIGN_REPLAYED };
        }
        this.nonces.add(replayKey);
        return { ok: true, code: 0, token };
    }

    public register(username: string, password: string, nickname?: string): FakeAccount {
        const account: FakeAccount = {
            accountId: String(this.nextAccountId++),
            username,
            password,
            nickname: nickname || username,
            channel: "password",
        };
        this.accounts.set(username, account);
        this.accountsById.set(account.accountId, account);
        return account;
    }

    private handle(req: any, res: any): void {
        const chunks: any[] = [];
        req.on("data", (chunk: any) => chunks.push(chunk));
        req.on("end", () => {
            const raw = Buffer.concat(chunks).toString("utf8");
            let body: any = null;
            if (raw) {
                try {
                    body = JSON.parse(raw);
                } catch (e) {
                    body = raw;
                }
            }
            this.requests.push({ method: req.method, url: req.url, headers: req.headers, body });

            const respond = (payload: any, status: number = 200) => {
                const send = () => {
                    if (res.writableEnded) {
                        return;
                    }
                    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
                    res.end(typeof payload === "string" ? payload : JSON.stringify(payload));
                };
                if (this.delayMs > 0) {
                    setTimeout(send, this.delayMs);
                } else {
                    send();
                }
            };

            if (this.httpStatusOverride > 0) {
                respond(this.rawBodyOverride === null ? "" : this.rawBodyOverride, this.httpStatusOverride);
                return;
            }
            if (this.rawBodyOverride !== null) {
                respond(this.rawBodyOverride);
                return;
            }

            const url = req.url as string;
            const method = req.method as string;

            if (method === "POST" && url === "/api/client/config") {
                if (this.failConfig) {
                    respond(this.fail(ErrorCode.SYSTEM_ERROR, "系统繁忙，请稍后再试"));
                    return;
                }
                const data: ClientConfigResponse = { serverDomain: this.serverDomain, config: this.configConfig };
                respond(this.ok(data));
                return;
            }

            if (method === "POST" && url === "/api/auth/register") {
                const username = String(body && body.username ? body.username : "").trim().toLowerCase();
                const password = String(body && body.password ? body.password : "");
                if (!/^[A-Za-z0-9_]{4,32}$/.test(username)) {
                    respond(this.fail(ErrorCode.PARAM_INVALID, "用户名需为 4-32 位字母、数字或下划线"));
                    return;
                }
                if (password.length < 6 || password.length > 32) {
                    respond(this.fail(ErrorCode.PARAM_INVALID, "密码长度需为 6-32 位"));
                    return;
                }
                if (this.accounts.has(username)) {
                    respond(this.fail(ErrorCode.USERNAME_EXISTS, "用户名已存在"));
                    return;
                }
                const account = this.register(username, password, body.nickname);
                const login = this.issueToken(account);
                login.newUser = true;
                respond(this.ok(login));
                return;
            }

            if (method === "POST" && url === "/api/auth/login/password") {
                const username = String(body && body.username ? body.username : "").trim().toLowerCase();
                const password = String(body && body.password ? body.password : "");
                const account = this.accounts.get(username);
                if (!account || account.password !== password) {
                    respond(this.fail(ErrorCode.PASSWORD_INVALID, "账号或密码错误"));
                    return;
                }
                respond(this.ok(this.issueToken(account)));
                return;
            }

            if (method === "POST" && url === "/api/auth/login/wechat") {
                const code = String(body && body.code ? body.code : "");
                if (code !== "wx_code_ok") {
                    respond(this.fail(ErrorCode.THIRD_PARTY_LOGIN_FAILED, "第三方登录失败"));
                    return;
                }
                let account = this.wxAccounts.get(code);
                if (!account) {
                    account = {
                        accountId: String(this.nextAccountId++),
                        username: "",
                        password: "",
                        nickname: "微信玩家",
                        channel: "wechat_mini",
                    };
                    this.wxAccounts.set(code, account);
                    this.accountsById.set(account.accountId, account);
                }
                respond(this.ok(this.issueToken(account)));
                return;
            }

            if (method === "POST" && url === "/api/auth/login/douyin") {
                const code = String(body && body.code ? body.code : "");
                if (code !== "dy_code_ok") {
                    respond(this.fail(ErrorCode.THIRD_PARTY_LOGIN_FAILED, "第三方登录失败"));
                    return;
                }
                let account = this.wxAccounts.get("douyin:" + code);
                if (!account) {
                    account = {
                        accountId: String(this.nextAccountId++),
                        username: "",
                        password: "",
                        nickname: "抖音玩家",
                        channel: "douyin_mini",
                    };
                    this.wxAccounts.set("douyin:" + code, account);
                    this.accountsById.set(account.accountId, account);
                }
                respond(this.ok(this.issueToken(account)));
                return;
            }

            if (method === "GET" && url.indexOf("/api/auth/me") === 0) {
                const verified = this.verifySigned(req);
                if (!verified.ok) {
                    respond(this.fail(verified.code, "签名校验失败"));
                    return;
                }
                const token = verified.token;
                respond(this.ok({
                    accountId: token.accountId,
                    accessId: req.headers["x-access-id"],
                    channel: token.channel,
                    nickname: token.nickname,
                    avatar: "",
                    expiresAt: token.expiresAt,
                }));
                return;
            }

            if (method === "POST" && url === "/api/auth/refresh") {
                const verified = this.verifySigned(req);
                if (!verified.ok) {
                    respond(this.fail(verified.code, "签名校验失败"));
                    return;
                }
                const oldAccessId = req.headers["x-access-id"];
                const oldToken = verified.token;
                this.tokens.delete(oldAccessId);
                const account = this.accountsById.get(oldToken.accountId);
                if (!account) {
                    respond(this.fail(ErrorCode.TOKEN_EXPIRED, "登录状态已过期，请重新登录"));
                    return;
                }
                respond(this.ok(this.issueToken(account)));
                return;
            }

            if (method === "POST" && url === "/api/auth/logout") {
                const verified = this.verifySigned(req);
                if (!verified.ok) {
                    respond(this.fail(verified.code, "签名校验失败"));
                    return;
                }
                this.tokens.delete(req.headers["x-access-id"]);
                respond(this.ok(null));
                return;
            }

            respond(this.fail(40400, "资源不存在"));
        });
    }
}

// ---------------------------------------------------------------------------
// 1. SHA-256 / HMAC-SHA256
// ---------------------------------------------------------------------------
function testHash(): void {
    section("1. SHA-256 / HMAC-SHA256（验证与 Node crypto 一致）");

    check(sha256Hex("") === "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", "SHA-256 空串标准向量");
    check(sha256Hex("abc") === "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", "SHA-256 'abc' 标准向量");

    const samples = [
        "a",
        "abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq",
        "a".repeat(1000),
        "猫星人-登录-测试",
        "😺 emoji 代理对",
        "x".repeat(55),
        "x".repeat(56),
        "x".repeat(63),
        "x".repeat(64),
        "x".repeat(65),
    ];
    let allMatch = true;
    for (const sample of samples) {
        const expected = nodeCrypto.createHash("sha256").update(sample, "utf8").digest("hex");
        if (sha256Hex(sample) !== expected) {
            allMatch = false;
            console.log("    mismatch:", JSON.stringify(sample));
        }
    }
    check(allMatch, "SHA-256 多组样例（含中文/emoji/分块边界）与 Node crypto 一致");

    // RFC 4231 test case 2
    check(
        hmacSha256Hex("Jefe", "what do ya want for nothing?") === "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843",
        "HMAC-SHA256 RFC 4231 用例 2",
    );

    const hmacSamples: Array<[string, string]> = [
        ["", ""],
        ["secret", "GET\n/api/auth/me\nacc_1\n1700000000000\nabcdef0123456789"],
        ["k".repeat(100), "超过 64 字节的密钥需先哈希"],
        ["猫星人密钥", "中文消息猫星人"],
        ["key", "x".repeat(200)],
    ];
    let hmacAllMatch = true;
    for (const [key, message] of hmacSamples) {
        const expected = nodeCrypto.createHmac("sha256", key).update(message, "utf8").digest("hex");
        if (hmacSha256Hex(key, message) !== expected) {
            hmacAllMatch = false;
            console.log("    hmac mismatch:", JSON.stringify(key));
        }
    }
    check(hmacAllMatch, "HMAC-SHA256 多组样例（空密钥/长密钥/中文）与 Node crypto 一致");
}

// ---------------------------------------------------------------------------
// 2. 签名头
// ---------------------------------------------------------------------------
function testSigner(): void {
    section("2. Signer（对齐 JavaGameService SignatureVerifier）");

    const canonical = buildCanonical("post", "/api/auth/logout", "acc_1", 1700000000000, "abcdef0123456789");
    check(
        canonical === "POST\n/api/auth/logout\nacc_1\n1700000000000\nabcdef0123456789",
        "签名原文格式：METHOD\\npathWithQuery\\naccessId\\ntimestamp\\nnonce",
        canonical,
    );

    const headers = buildSignedHeaders({
        method: "POST",
        pathWithQuery: "/api/auth/logout",
        accessId: "acc_1",
        secret: "my-secret",
        timestamp: 1700000000000,
        nonce: "abcdef0123456789",
    });
    const expectedSign = nodeCrypto.createHmac("sha256", "my-secret").update(canonical).digest("hex");
    check(headers["X-Access-Id"] === "acc_1", "X-Access-Id 头");
    check(headers["X-Timestamp"] === "1700000000000", "X-Timestamp 头为毫秒时间戳字符串");
    check(headers["X-Nonce"] === "abcdef0123456789", "X-Nonce 头");
    check(headers["X-Sign"] === expectedSign, "X-Sign 为 HMAC-SHA256 十六进制小写");

    const nonce = createNonce();
    check(/^[0-9a-f]{24}$/.test(nonce), "默认 nonce 为 24 位十六进制");
    const nonceSet = new Set<string>();
    for (let i = 0; i < 20; i++) {
        nonceSet.add(createNonce());
    }
    check(nonceSet.size === 20, "连续生成的 nonce 不重复");

    const autoHeaders = buildSignedHeaders({
        method: "GET",
        pathWithQuery: "/api/auth/me",
        accessId: "acc_1",
        secret: "my-secret",
    });
    check(autoHeaders["X-Nonce"].length >= 8 && autoHeaders["X-Nonce"].length <= 64, "默认 nonce 长度满足服务端 8-64 约束");
    check(Date.now() - Number(autoHeaders["X-Timestamp"]) < 2000, "默认时间戳取当前时间");
}

// ---------------------------------------------------------------------------
// 3. 环境判定
// ---------------------------------------------------------------------------
function testEnv(): void {
    section("3. EnvDetect（根据环境选择登录方式）");

    check(
        resolveLoginMode({ isDev: true, isWechatGame: true, isByteDanceMiniGame: false }) === "password",
        "测试环境（DEV）优先使用账号密码登录，即使平台标记为小游戏",
    );
    check(
        resolveLoginMode({ isDev: false, isWechatGame: true, isByteDanceMiniGame: false }) === "wechat_mini",
        "微信小游戏构建 → wechat_mini",
    );
    check(
        resolveLoginMode({ isDev: false, isWechatGame: false, isByteDanceMiniGame: true }) === "douyin_mini",
        "抖音小游戏构建 → douyin_mini",
    );
    check(
        resolveLoginMode({ isDev: false, isWechatGame: false, isByteDanceMiniGame: false }) === "password",
        "普通 Web / 非小游戏平台 → password",
    );
    check(
        resolveLoginMode({ isDev: true, isWechatGame: false, isByteDanceMiniGame: false, forceMode: "douyin_mini" }) === "douyin_mini",
        "forceMode 优先级最高",
    );
    check(isMiniGameMode("wechat_mini") && isMiniGameMode("douyin_mini") && !isMiniGameMode("password"), "isMiniGameMode 判定");

    check(resolvePlatformName({ isBrowser: true, os: "Windows" }) === "web", "浏览器预览 platform=web");
    check(resolvePlatformName({ isBrowser: false, os: "Android" }) === "android", "安卓 platform=android");
    check(resolvePlatformName({ isBrowser: false, os: "iOS" }) === "ios", "iOS platform=ios");
    check(resolvePlatformName({ isBrowser: false, os: "Windows" }) === "windows", "Windows platform=windows");
    check(resolvePlatformName({ isBrowser: false, os: "OS X" }) === "macos", "macOS platform=macos");
    check(resolvePlatformName({ isBrowser: false, os: "OHOS" }) === "harmonyos", "鸿蒙 platform=harmonyos");
    check(resolvePlatformName({ isBrowser: false, os: "Unknown" }) === "web", "未知系统回退 platform=web");
}

// ---------------------------------------------------------------------------
// 4. 会话存储
// ---------------------------------------------------------------------------
function testSessionStore(): void {
    section("4. SessionStore（会话持久化与设备标识）");

    const storage = new MemoryStorage();
    const store = new SessionStore(storage);
    const session: LoginResponse = {
        accountId: "1",
        accessId: "acc_1",
        secret: "sec_1",
        channel: "password",
        nickname: "tester",
        avatar: "",
        expiresAt: Date.now() + 60000,
        newUser: false,
    };

    check(store.load(Date.now()) === null, "空存储 load 返回 null");
    store.save(session);
    const loaded = store.load(Date.now());
    check(!!loaded && loaded.accessId === "acc_1" && loaded.secret === "sec_1" && loaded.nickname === "tester", "保存后可还原会话");
    check(!!storage.getItem(SESSION_STORAGE_KEY), "会话写入约定的存储 key");

    check(store.load(Date.now() + 120000) === null, "过期会话 load 返回 null");
    store.clear();
    check(storage.getItem(SESSION_STORAGE_KEY) === null, "clear 清除存储");

    storage.setItem(SESSION_STORAGE_KEY, "{not-json");
    check(parseSession("{not-json") === null, "损坏 JSON 返回 null");
    storage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ accountId: "1", accessId: "", secret: "x", expiresAt: 0 }));
    check(parseSession(storage.getItem(SESSION_STORAGE_KEY)) === null, "缺 accessId 视为无效会话");

    const deviceId1 = getOrCreateDeviceId(storage);
    const deviceId2 = getOrCreateDeviceId(storage);
    check(/^[0-9a-f]{32}$/.test(deviceId1), "deviceId 为 32 位十六进制");
    check(deviceId1 === deviceId2, "deviceId 持久化后保持一致");
    check(DEFAULT_LOGIN_SERVER_URL === "http://127.0.0.1:8081", "默认登录服地址 127.0.0.1:8081");
    check(DEFAULT_APP_VERSION === "0.1.0", "默认客户端版本号");
}

// ---------------------------------------------------------------------------
// 5. 密码登录全流程 + 签名接口 + 刷新 + 注销（H5Api）
// ---------------------------------------------------------------------------
async function testPasswordLoginFlow(server: FakeGameService): Promise<void> {
    section("5. H5Api 登录流程（先取配置 → 弹账号密码登录 → 会话/签名接口/刷新/注销）");
    server.reset();
    const storage = new MemoryStorage();
    const transport = new NodeHttpTransport();
    let panelOpened = 0;
    let panelBaseUrl = "";
    let panelApiBaseUrl = "";
    let firstRequestInsidePanel = "";

    const makeApi = (showPasswordLogin?: any) => new H5Api({
        bootstrapUrl: server.origin,
        platform: "web",
        deviceId: "device-test-001",
        transport,
        storage,
        appVersion: "0.1.0",
        showPasswordLogin: showPasswordLogin || (async (api: LoginApi, ctx: any) => {
            panelOpened++;
            panelBaseUrl = ctx.baseUrl;
            panelApiBaseUrl = api.baseUrl;
            firstRequestInsidePanel = server.requests.length > 0 ? server.requests[0].url : "";
            // 先尝试登录一个不存在的账号 → 服务端返回 40003
            const failed = await api.loginPassword("tester_1", "secret123");
            if (failed.code !== 0) {
                return failed;
            }
            return api.loginPassword("tester_1", "secret123");
        }),
    });

    // 5.1 先取配置，再进入登录界面；首次登录失败（账号不存在）
    const failedApi = makeApi();
    const failedResult = await failedApi.login();
    check(panelOpened === 1, "配置请求成功后弹出了账号密码登录界面（presenter 被调用）");
    check(firstRequestInsidePanel === "/api/client/config", "登录界面弹出前已先完成 /api/client/config 请求", firstRequestInsidePanel);
    check(failedResult.code === ErrorCode.PASSWORD_INVALID, "账号不存在时返回服务端错误码 40003", failedResult);
    check(!failedApi.isLoggedIn && failedApi.session === null, "登录失败不写入会话");
    check(storage.getItem(SESSION_STORAGE_KEY) === null, "登录失败不持久化会话");

    const configReq = server.requests[0];
    check(configReq.method === "POST" && configReq.url === "/api/client/config", "第一步请求 POST /api/client/config");
    check(
        configReq.body.channel === "password" && configReq.body.platform === "web"
        && configReq.body.appVersion === "0.1.0" && configReq.body.deviceId === "device-test-001",
        "配置请求携带 channel/platform/appVersion/deviceId",
        configReq.body,
    );
    check(configReq.body.promoCode === undefined && configReq.body.promoChannel === undefined, "未配置推广参数时不发送空字段");
    check(panelBaseUrl === server.origin && panelApiBaseUrl === server.origin, "配置返回的 serverDomain 已生效（去掉末尾斜杠）", { panelBaseUrl, panelApiBaseUrl });

    const loginReq = server.lastRequestByPath("/api/auth/login/password");
    check(!!loginReq && loginReq.body.username === "tester_1" && loginReq.body.password === "secret123", "密码登录请求体 {username,password}（明文仅走 HTTPS/测试服）", loginReq && loginReq.body);

    // 5.2 在登录界面内注册（注册成功直接返回登录态）
    server.requests = [];
    panelOpened = 0;
    const registerApi = makeApi(async (api: LoginApi) => {
        panelOpened++;
        return api.register("tester_1", "secret123");
    });
    const registerResult = await registerApi.login();
    check(registerApi.mode === "password" && registerApi.platformName === "h5", "H5Api 实例 mode=password / platformName=h5");
    check(panelOpened === 1, "测试环境登录会弹出账号密码界面");
    check(registerResult.code === ErrorCode.SUCCESS && registerResult.data && registerResult.data.newUser === true, "界面内注册成功并返回 newUser=true", registerResult);
    const session1: LoginResponse = registerResult.data;
    check(session1.accountId === "1" && !!session1.accessId && !!session1.secret && session1.channel === "password", "登录响应包含 accountId/accessId/secret/channel");
    check(registerApi.isLoggedIn && registerApi.session !== null && registerApi.session.accessId === session1.accessId, "登录成功后保存会话");
    const registerReq = server.lastRequestByPath("/api/auth/register");
    check(!!registerReq && registerReq.body.username === "tester_1" && registerReq.body.password === "secret123" && registerReq.body.nickname === undefined, "注册请求体 {username,password}，不发送空 nickname", registerReq && registerReq.body);
    check(server.requests[0].url === "/api/client/config", "每次 login() 都先请求配置");
    check(registerApi.getConfigValue<boolean>("enableShare") === true, "可读取配置 K-V：enableShare=true");
    check(registerApi.getConfigValue("notExist") === undefined, "未配置的 K 返回 undefined");
    const savedRaw = storage.getItem(SESSION_STORAGE_KEY);
    check(!!savedRaw && JSON.parse(savedRaw).accessId === session1.accessId, "会话已写入 localStorage");

    // 5.3 新实例从存储恢复会话，调用签名接口 /api/auth/me
    const restored = makeApi(async () => {
        throw new Error("已登录情况下不应自动弹登录界面");
    });
    check(restored.isLoggedIn && restored.session && restored.session.accessId === session1.accessId, "新实例可从存储恢复未过期会话");
    const meResult = await restored.me();
    check(meResult.code === ErrorCode.SUCCESS && meResult.data && meResult.data.nickname === "tester_1", "签名接口 GET /api/auth/me 成功", meResult);
    const meReq = server.lastRequestByPath("/api/auth/me");
    check(!!meReq && !!meReq.headers["x-access-id"] && !!meReq.headers["x-timestamp"] && !!meReq.headers["x-nonce"] && !!meReq.headers["x-sign"], "签名请求附带 X-Access-Id / X-Timestamp / X-Nonce / X-Sign 四个请求头", meReq && meReq.headers);
    const rawRequestText = JSON.stringify(meReq);
    check(rawRequestText.indexOf(session1.secret) === -1, "secret 不出现在请求头/请求体中");

    // 5.4 带查询串的签名接口（签名原文 pathWithQuery 需包含查询串）
    const meWithQuery = await restored.client.api.me(session1, { t: 123, tag: "a b" });
    check(meWithQuery.code === ErrorCode.SUCCESS, "查询串按 URL 编码拼接并纳入签名原文", meWithQuery);
    const queryReq = server.requests[server.requests.length - 1];
    check(queryReq.url === "/api/auth/me?t=123&tag=a%20b", "查询串编码正确", queryReq.url);

    // 5.5 错误 secret → 40102 签名错误
    const badSign = await restored.client.api.me({ accessId: session1.accessId, secret: "wrong-secret" });
    check(badSign.code === ErrorCode.SIGN_INVALID, "错误 secret 被服务端判定 40102 签名错误", badSign);

    // 5.6 重放同一签名头 → 40104
    const fixedNow = Date.now();
    const replayHttp = new HttpClient({
        baseUrl: server.origin,
        transport,
        now: () => fixedNow,
        nonce: () => "fixednonce12345",
    });
    const replaySession = { accessId: session1.accessId, secret: session1.secret };
    const firstMe = await replayHttp.request<any>("GET", "/api/auth/me", { session: replaySession });
    check(firstMe.code === ErrorCode.SUCCESS && firstMe.data && firstMe.data.nickname === "tester_1", "固定 nonce 首次签名请求成功", firstMe);
    const replayMe = await replayHttp.request<any>("GET", "/api/auth/me", { session: replaySession });
    check(replayMe.code === ErrorCode.SIGN_REPLAYED, "重复 nonce 被服务端判定 40104 重放", replayMe);

    // 5.7 refresh：新凭证替换旧凭证，旧 accessId 失效
    const refreshed = await restored.refresh();
    check(refreshed.code === ErrorCode.SUCCESS && refreshed.data && restored.session !== null && restored.session.accessId === refreshed.data.accessId, "refresh 成功并更新本地会话");
    check(refreshed.data.accessId !== session1.accessId && refreshed.data.secret !== session1.secret, "refresh 轮换 accessId 与 secret");
    const oldAfterRefresh = await restored.client.api.me(session1);
    check(oldAfterRefresh.code === ErrorCode.TOKEN_EXPIRED, "refresh 后旧 accessId 失效（40101）", oldAfterRefresh);
    const meAfterRefresh = await restored.me();
    check(meAfterRefresh.code === ErrorCode.SUCCESS, "refresh 后新凭证可正常访问签名接口");

    // 5.8 logout 清理本地会话
    const sessionBeforeLogout = restored.session;
    const logoutResult = await restored.logout();
    check(logoutResult.code === ErrorCode.SUCCESS, "logout 接口成功");
    check(!restored.isLoggedIn && restored.session === null && storage.getItem(SESSION_STORAGE_KEY) === null, "logout 后清理内存与持久化会话");
    const afterLogout = await restored.client.api.me(sessionBeforeLogout);
    check(afterLogout.code === ErrorCode.TOKEN_EXPIRED, "logout 后服务端令牌失效");
    const noSessionMe = await restored.me();
    check(noSessionMe.code === ErrorCode.CLIENT_NOT_LOGGED_IN, "未登录调用 me() 返回本地错误 CLIENT_NOT_LOGGED_IN");
    const secondLogout = await restored.logout();
    check(secondLogout.code === ErrorCode.SUCCESS, "未登录时 logout 幂等成功");
}

// ---------------------------------------------------------------------------
// 6. 环境分支：配置失败 / serverDomain 空 / 微信 / 抖音
// ---------------------------------------------------------------------------
async function testModeDispatch(server: FakeGameService): Promise<void> {
    section("6. 环境分支（配置失败/空 serverDomain/微信/抖音 各自平台实例）");
    const transport = new NodeHttpTransport();
    const common = (overrides: any = {}) => Object.assign({
        bootstrapUrl: server.origin,
        platform: "web",
        deviceId: "d1",
        transport,
        storage: new MemoryStorage(),
    }, overrides);

    // 6.1 配置请求失败：不弹登录界面
    server.reset();
    server.failConfig = true;
    let panelOpened = 0;
    const apiA = new H5Api(common({
        showPasswordLogin: async () => {
            panelOpened++;
            return { code: 0, message: "ok", data: null, timestamp: Date.now() };
        },
    }));
    const failResult = await apiA.login();
    check(panelOpened === 0, "获取配置失败时不弹出登录界面");
    check(failResult.code === ErrorCode.SYSTEM_ERROR && failResult.message.indexOf("获取服务器配置失败") === 0, "配置失败透传服务端错误码与原因", failResult);

    // 6.2 serverDomain 为空 → 保留起始登录服地址
    server.reset();
    server.serverDomain = "";
    let seenBaseUrl = "";
    const apiB = new H5Api(common({
        bootstrapUrl: server.origin + "/",
        promoCode: "campaign_a",
        promoChannel: "douyin_ad",
        showPasswordLogin: async (_api: LoginApi, ctx: any) => {
            seenBaseUrl = ctx.baseUrl;
            return { code: ErrorCode.CLIENT_CANCELLED, message: "cancelled", data: null, timestamp: Date.now() };
        },
    }));
    const canceled = await apiB.login();
    check(seenBaseUrl === server.origin, "serverDomain 为空时回退起始登录服地址（并去掉末尾斜杠）", seenBaseUrl);
    check(canceled.code === ErrorCode.CLIENT_CANCELLED, "登录界面关闭时返回 CLIENT_CANCELLED", canceled);
    const configReq = server.requests[0];
    check(configReq.body.promoCode === "campaign_a" && configReq.body.promoChannel === "douyin_ad", "推广参数随配置请求发送");

    // 6.3 自定义 resolveBaseUrl 优先于 serverDomain
    server.reset();
    let resolveCalledWith = "";
    let customBase = "";
    const apiCustom = new H5Api(common({
        resolveBaseUrl: (config: ClientConfigResponse, bootstrap: string) => {
            resolveCalledWith = config.serverDomain;
            return bootstrap;
        },
        showPasswordLogin: async (_api: LoginApi, ctx: any) => {
            customBase = ctx.baseUrl;
            return { code: ErrorCode.CLIENT_CANCELLED, message: "cancelled", data: null, timestamp: Date.now() };
        },
    }));
    await apiCustom.login();
    check(resolveCalledWith === server.serverDomain, "resolveBaseUrl 收到配置响应与 bootstrapUrl 参数", resolveCalledWith);
    check(customBase === server.origin, "resolveBaseUrl 可自定义后续接口 baseUrl（覆盖 serverDomain）", customBase);

    // 6.4 微信小游戏：先配置，再 wx.login code 登录
    server.reset();
    let wechatCalls = 0;
    const apiWx = new WeChatGameApi(common({
        platform: "android",
        deviceId: "d-wx",
        requestWechatCode: async () => {
            wechatCalls++;
            return { code: "wx_code_ok" };
        },
    }));
    const wxResult = await apiWx.login();
    check(apiWx.mode === "wechat_mini" && apiWx.platformName === "wechat_mini" && apiWx.isLoggedIn, "WeChatGameApi 实例 mode=wechat_mini 且登录成功");
    check(wxResult.code === ErrorCode.SUCCESS && wxResult.data && wxResult.data.channel === "wechat_mini", "微信小游戏登录成功", wxResult);
    check(wechatCalls === 1, "微信小游戏调用 wx.login 获取 code（注入的 requestWechatCode）");
    check(server.requests[0].url === "/api/client/config" && server.requests[0].body.channel === "wechat_mini", "微信环境配置请求 channel=wechat_mini");
    const wxLoginReq = server.lastRequestByPath("/api/auth/login/wechat");
    check(!!wxLoginReq && wxLoginReq.body.code === "wx_code_ok", "微信登录请求体 {code}", wxLoginReq && wxLoginReq.body);
    const wxPaths = server.requests.map((r) => r.url);
    check(wxPaths.indexOf("/api/client/config") < wxPaths.indexOf("/api/auth/login/wechat"), "微信登录同样先请求配置再登录", wxPaths);

    // 6.5 微信授权失败：不发起登录请求
    server.reset();
    const apiWxFail = new WeChatGameApi(common({
        platform: "ios",
        deviceId: "d-wx2",
        requestWechatCode: async () => {
            throw new Error("用户取消授权");
        },
    }));
    const wxFailResult = await apiWxFail.login();
    check(wxFailResult.code === ErrorCode.THIRD_PARTY_LOGIN_FAILED && wxFailResult.message.indexOf("用户取消授权") >= 0, "wx.login 失败返回 40002 并带原因", wxFailResult);
    check(!server.lastRequestByPath("/api/auth/login/wechat"), "wx.login 失败时不请求登录接口");
    check(!apiWxFail.isLoggedIn, "wx.login 失败不写会话");

    // 6.6 微信未返回 code
    const apiWxEmpty = new WeChatGameApi(common({
        platform: "ios",
        deviceId: "d-wx3",
        requestWechatCode: async () => ({ code: "" }),
    }));
    const wxEmptyResult = await apiWxEmpty.login();
    check(wxEmptyResult.code === ErrorCode.THIRD_PARTY_LOGIN_FAILED, "wx.login 未返回 code 时返回 40002", wxEmptyResult);

    // 6.7 抖音小游戏：code + anonymousCode
    server.reset();
    const apiDy = new DouyinGameApi(common({
        platform: "android",
        deviceId: "d-dy",
        requestDouyinCode: async () => ({ code: "dy_code_ok", anonymousCode: "anon_1" }),
    }));
    const dyResult = await apiDy.login();
    check(apiDy.mode === "douyin_mini" && apiDy.platformName === "douyin_mini" && apiDy.isLoggedIn, "DouyinGameApi 实例 mode=douyin_mini 且登录成功");
    check(dyResult.code === ErrorCode.SUCCESS && dyResult.data && dyResult.data.channel === "douyin_mini", "抖音小游戏登录成功", dyResult);
    const dyReq = server.lastRequestByPath("/api/auth/login/douyin");
    check(!!dyReq && dyReq.body.code === "dy_code_ok" && dyReq.body.anonymousCode === "anon_1", "抖音登录请求体 {code, anonymousCode}", dyReq && dyReq.body);
    check(server.requests[0].body.channel === "douyin_mini", "抖音环境配置请求 channel=douyin_mini");

    // 6.8 抖音服务端判定失败
    server.reset();
    const apiDyBad = new DouyinGameApi(common({
        deviceId: "d-dy2",
        requestDouyinCode: async () => ({ code: "bad_code" }),
    }));
    const dyBadResult = await apiDyBad.login();
    check(dyBadResult.code === ErrorCode.THIRD_PARTY_LOGIN_FAILED && dyBadResult.message === "第三方登录失败", "抖音 code 无效时透传服务端错误", dyBadResult);
    check(!apiDyBad.isLoggedIn, "抖音登录失败不写会话");
}

// ---------------------------------------------------------------------------
// 7. 网络与响应异常
// ---------------------------------------------------------------------------
async function testNetworkErrors(server: FakeGameService): Promise<void> {
    section("7. 网络与响应异常（超时 / 连接失败 / HTTP 异常 / 响应格式错误）");
    const transport = new NodeHttpTransport();

    const baseOptions = (overrides: any = {}) => Object.assign({
        bootstrapUrl: server.origin,
        platform: "web",
        deviceId: "d1",
        transport,
        storage: new MemoryStorage(),
        showPasswordLogin: async () => ({
            code: ErrorCode.CLIENT_CANCELLED,
            message: "cancelled",
            data: null,
            timestamp: Date.now(),
        }),
    }, overrides);

    // 7.1 超时：服务端延迟 400ms，客户端超时 80ms
    server.reset();
    server.delayMs = 400;
    const timeoutApi = new H5Api(baseOptions({ timeoutMs: 80 }));
    const started = Date.now();
    const timeoutResult = await timeoutApi.login();
    const elapsed = Date.now() - started;
    check(timeoutResult.code === ErrorCode.CLIENT_TIMEOUT, "请求超时返回 CLIENT_TIMEOUT", timeoutResult);
    check(timeoutResult.message.indexOf("获取服务器配置失败") === 0 && elapsed < 380, "超时在客户端超时阈值附近结束且不阻塞", { elapsed, message: timeoutResult.message });
    server.delayMs = 0;

    // 7.2 HTTP 500
    server.reset();
    server.httpStatusOverride = 500;
    const http500 = await new H5Api(baseOptions()).login();
    check(http500.code === ErrorCode.CLIENT_NETWORK_ERROR && http500.message.indexOf("HTTP 500") >= 0, "HTTP 500 返回 CLIENT_NETWORK_ERROR", http500);
    server.httpStatusOverride = 0;

    // 7.3 非 JSON 响应
    server.reset();
    server.rawBodyOverride = "<html>bad gateway</html>";
    const badJson = await new H5Api(baseOptions()).login();
    check(badJson.code === ErrorCode.CLIENT_BAD_RESPONSE, "非 JSON 响应返回 CLIENT_BAD_RESPONSE", badJson);
    server.rawBodyOverride = "{}";
    const noCode = await new H5Api(baseOptions()).login();
    check(noCode.code === ErrorCode.CLIENT_BAD_RESPONSE, "缺少 code 字段的 JSON 返回 CLIENT_BAD_RESPONSE", noCode);
    server.rawBodyOverride = null;

    // 7.4 连接失败（先占用端口再关闭，得到一个无人监听的端口）
    const closedPort = await new Promise<number>((resolve) => {
        const probe = nodeHttp.createServer();
        probe.listen(0, "127.0.0.1", () => {
            const port = probe.address().port;
            probe.close(() => resolve(port));
        });
    });
    const refusedApi = new H5Api(baseOptions({ bootstrapUrl: `http://127.0.0.1:${closedPort}` }));
    const refused = await refusedApi.login();
    check(refused.code === ErrorCode.CLIENT_NETWORK_ERROR, "连接被拒绝返回 CLIENT_NETWORK_ERROR", refused);
    check(refused.message.indexOf("获取服务器配置失败") === 0, "网络失败同样包装为配置获取失败");
}

// ---------------------------------------------------------------------------
// 8. 配置下发切换服务器地址
// ---------------------------------------------------------------------------
async function testServerDomainSwitch(server: FakeGameService): Promise<void> {
    section("8. 配置下发 serverDomain 切换后续接口地址");

    // 启动第二个假服务，模拟配置服与业务服分离：配置由 bootstrap 返回，登录请求应发往 serverDomain
    const second = new FakeGameService();
    await second.start();
    server.reset();
    second.reset();
    server.serverDomain = second.origin + "/";
    second.serverDomain = second.origin + "/";

    const storage = new MemoryStorage();
    const api = new H5Api({
        bootstrapUrl: server.origin,
        platform: "web",
        deviceId: "d-switch",
        transport: new NodeHttpTransport(),
        storage,
        showPasswordLogin: async (loginApi: LoginApi) => {
            await loginApi.register("switcher_1", "pass123456");
            return loginApi.loginPassword("switcher_1", "pass123456");
        },
    });
    const result = await api.login();
    check(result.code === ErrorCode.SUCCESS, "配置下发 serverDomain 后登录成功", result);
    check(api.baseUrl === second.origin, "后续接口 baseUrl 切换为 serverDomain", api.baseUrl);
    check(server.requests.length === 1 && server.requests[0].url === "/api/client/config", "起始服只收到 /api/client/config 请求", server.requests.map((r) => r.url));
    check(!!second.lastRequestByPath("/api/auth/register") && !!second.lastRequestByPath("/api/auth/login/password"), "注册/登录请求全部发往 serverDomain", second.requests.map((r) => r.url));

    // 自定义 baseUrl 不可达时登录返回网络错误
    const deadApi = new H5Api({
        bootstrapUrl: server.origin,
        platform: "web",
        deviceId: "d-switch",
        transport: new NodeHttpTransport(),
        storage: new MemoryStorage(),
        resolveBaseUrl: () => "http://127.0.0.1:1",
        showPasswordLogin: async (loginApi: LoginApi) => loginApi.loginPassword("switcher_1", "pass123456"),
    });
    const deadResult = await deadApi.login();
    check(deadResult.code === ErrorCode.CLIENT_NETWORK_ERROR, "自定义 baseUrl 不可达时登录返回网络错误", deadResult);

    await second.stop();
}

// ---------------------------------------------------------------------------
// 9. 平台能力接口：充值 / 看广告 / 埋点（不同平台实例不同实现）
// ---------------------------------------------------------------------------
async function testPlatformCapabilities(server: FakeGameService): Promise<void> {
    section("9. 平台抽象接口（H5Api / WeChatGameApi / DouyinGameApi：充值、看广告、埋点）");
    const transport = new NodeHttpTransport();
    const common = {
        bootstrapUrl: server.origin,
        platform: "web",
        deviceId: "d-cap",
        transport,
        storage: new MemoryStorage(),
    };

    // 9.1 H5Api：测试环境模拟充值/看广告成功
    const h5 = new H5Api({
        ...common,
        showPasswordLogin: async () => ({
            code: ErrorCode.CLIENT_CANCELLED,
            message: "cancelled",
            data: null,
            timestamp: Date.now(),
        }),
    });
    const payOk = await h5.pay({ orderId: "ORDER_1", productId: "gem_60", productName: "60钻石", amount: 600 });
    check(
        payOk.code === ErrorCode.SUCCESS && !!payOk.data && payOk.data.orderId === "ORDER_1"
        && payOk.data.platform === "h5" && payOk.data.simulated === true,
        "H5Api.pay 测试环境模拟充值成功（simulated=true）",
        payOk,
    );
    const payNoOrder = await h5.pay({ orderId: "", productId: "gem_60", amount: 600 });
    check(payNoOrder.code === ErrorCode.PARAM_INVALID, "H5Api.pay 缺少订单号返回 PARAM_INVALID", payNoOrder);
    const payNoProduct = await h5.pay({ orderId: "O2", productId: "", amount: 600 });
    check(payNoProduct.code === ErrorCode.PARAM_INVALID, "H5Api.pay 缺少商品返回 PARAM_INVALID", payNoProduct);
    const payBadAmount = await h5.pay({ orderId: "O3", productId: "gem_60", amount: 0 });
    check(payBadAmount.code === ErrorCode.PARAM_INVALID, "H5Api.pay 金额 <= 0 返回 PARAM_INVALID", payBadAmount);

    const preloadH5 = await h5.preloadRewardedVideoAd();
    check(preloadH5.code === ErrorCode.SUCCESS, "H5Api.preloadRewardedVideoAd 成功");
    const adH5 = await h5.showRewardedVideoAd();
    check(
        adH5.code === ErrorCode.SUCCESS && !!adH5.data && adH5.data.state === AdPlayState.success && adH5.data.simulated === true,
        "H5Api.showRewardedVideoAd 模拟看完广告成功（simulated=true）",
        adH5,
    );
    h5.reportEvent("login_test_event", { a: 1 });
    check(true, "H5Api.reportEvent 不抛异常");

    // 9.2 H5Api 未注入登录界面
    server.reset();
    const noUi = new H5Api(common);
    const noUiResult = await noUi.login();
    check(noUiResult.code === ErrorCode.CLIENT_NOT_SUPPORTED, "H5Api 未注入登录界面时 login 返回 CLIENT_NOT_SUPPORTED", noUiResult);

    // 9.3 微信 / 抖音平台实现（Node 环境无 wx/tt）：广告/埋点/充值给出明确结果且不崩溃
    const wxApi = new WeChatGameApi({ ...common, requestWechatCode: async () => ({ code: "x" }) });
    const wxPay = await wxApi.pay({ orderId: "O4", productId: "gem_60", amount: 600 });
    check(wxPay.code === ErrorCode.CLIENT_NOT_SUPPORTED, "WeChatGameApi.pay 未接入时返回 CLIENT_NOT_SUPPORTED", wxPay);
    const wxPreload = await wxApi.preloadRewardedVideoAd();
    check(wxPreload.code === ErrorCode.CLIENT_NOT_SUPPORTED, "WeChatGameApi.preloadRewardedVideoAd 无 wx 环境返回 CLIENT_NOT_SUPPORTED", wxPreload);
    const wxAd = await wxApi.showRewardedVideoAd();
    check(
        wxAd.code === ErrorCode.CLIENT_NOT_SUPPORTED && !!wxAd.data && wxAd.data.state === AdPlayState.error,
        "WeChatGameApi.showRewardedVideoAd 无 wx 环境返回不支持且 state=error",
        wxAd,
    );
    wxApi.reportEvent("login_test_event", {});
    check(true, "WeChatGameApi.reportEvent 无 wx 环境安全忽略");

    const dyApi = new DouyinGameApi({ ...common, requestDouyinCode: async () => ({ code: "y" }) });
    const dyPay = await dyApi.pay({ orderId: "O5", productId: "gem_60", amount: 600 });
    check(dyPay.code === ErrorCode.CLIENT_NOT_SUPPORTED, "DouyinGameApi.pay 未接入时返回 CLIENT_NOT_SUPPORTED", dyPay);
    const dyPreload = await dyApi.preloadRewardedVideoAd();
    check(dyPreload.code === ErrorCode.CLIENT_NOT_SUPPORTED, "DouyinGameApi.preloadRewardedVideoAd 无 tt 环境返回 CLIENT_NOT_SUPPORTED", dyPreload);
    const dyAd = await dyApi.showRewardedVideoAd();
    check(
        dyAd.code === ErrorCode.CLIENT_NOT_SUPPORTED && !!dyAd.data && dyAd.data.state === AdPlayState.error,
        "DouyinGameApi.showRewardedVideoAd 无 tt 环境返回不支持且 state=error",
        dyAd,
    );
    dyApi.reportEvent("login_test_event", {});
    check(true, "DouyinGameApi.reportEvent 无 tt 环境安全忽略");

    check(
        h5.platformName === "h5" && wxApi.platformName === "wechat_mini" && dyApi.platformName === "douyin_mini",
        "三个平台实例各自实现独立（platformName 区分）",
        [h5.platformName, wxApi.platformName, dyApi.platformName],
    );
    check(
        h5.mode === "password" && wxApi.mode === "wechat_mini" && dyApi.mode === "douyin_mini",
        "平台实例固定各自的登录渠道 mode",
    );
}

// ---------------------------------------------------------------------------
// 10. 小游戏平台实现（注入全局 wx / tt 假对象，验证激励视频与埋点）
// ---------------------------------------------------------------------------
async function testMiniGameAdapters(server: FakeGameService): Promise<void> {
    section("10. 小游戏平台实现（wx / tt 假对象：激励视频、重试、埋点、配置广告位）");
    const g: any = globalThis;

    class FakeRewardedAd {
        public closeCb: any = null;
        public errorCb: any = null;
        public loads = 0;
        public shows = 0;
        public showImpl: () => Promise<void> = () => Promise.resolve();
        public loadImpl: () => Promise<void> = () => Promise.resolve();

        onClose(cb: any): void {
            this.closeCb = cb;
        }

        onError(cb: any): void {
            this.errorCb = cb;
        }

        load(): Promise<void> {
            this.loads++;
            return this.loadImpl();
        }

        show(): Promise<void> {
            this.shows++;
            return this.showImpl();
        }
    }

    // ---- 微信小游戏 ----
    const wxCreated: any[] = [];
    const wxEvents: Array<{ event: string; data: any }> = [];
    const wxAd = new FakeRewardedAd();
    g.wx = {
        createRewardedVideoAd: (opts: any) => {
            wxCreated.push(opts);
            return wxAd;
        },
        reportEvent: (event: string, data: any) => {
            wxEvents.push({ event, data });
        },
    };

    const wxBase = {
        bootstrapUrl: server.origin,
        platform: "android",
        deviceId: "d-wx-ad",
        transport: new NodeHttpTransport(),
        storage: new MemoryStorage(),
    };
    const wxApi = new WeChatGameApi({ ...wxBase, rewardedVideoAdUnitId: "adunit-wx-test" });

    const wxNoAd = new WeChatGameApi(wxBase);
    const noAdResult = await wxNoAd.showRewardedVideoAd();
    check(
        noAdResult.code === ErrorCode.CLIENT_NOT_SUPPORTED && noAdResult.message.indexOf("adUnitId") >= 0,
        "未配置广告位返回 CLIENT_NOT_SUPPORTED 并提示 adUnitId",
        noAdResult,
    );

    const pre = await wxApi.preloadRewardedVideoAd();
    check(
        pre.code === ErrorCode.SUCCESS && wxCreated.length === 1
        && wxCreated[0].adUnitId === "adunit-wx-test" && wxAd.loads === 1,
        "微信预加载：按广告位创建实例并调用 load()",
        wxCreated,
    );

    let showPromise = wxApi.showRewardedVideoAd();
    check(wxAd.shows === 1, "微信 showRewardedVideoAd 调用 ad.show()");
    const busy = await wxApi.showRewardedVideoAd();
    check(busy.code === ErrorCode.CLIENT_AD_BUSY, "广告播放中重复调用返回 CLIENT_AD_BUSY", busy);
    wxAd.closeCb({ isEnded: true });
    const showDone = await showPromise;
    check(
        showDone.code === ErrorCode.SUCCESS && !!showDone.data && showDone.data.state === AdPlayState.success,
        "onClose({isEnded:true}) → AdPlayState.success",
        showDone,
    );

    showPromise = wxApi.showRewardedVideoAd();
    wxAd.closeCb({ isEnded: false });
    const showAbort = await showPromise;
    check(
        showAbort.code === ErrorCode.SUCCESS && !!showAbort.data && showAbort.data.state === AdPlayState.fail,
        "onClose({isEnded:false}) → AdPlayState.fail（中途退出不发奖励）",
        showAbort,
    );

    showPromise = wxApi.showRewardedVideoAd();
    wxAd.closeCb(undefined);
    const showLegacy = await showPromise;
    check(
        showLegacy.code === ErrorCode.SUCCESS && !!showLegacy.data && showLegacy.data.state === AdPlayState.success,
        "低版本基础库 onClose(undefined) 视为完整播放",
        showLegacy,
    );

    showPromise = wxApi.showRewardedVideoAd();
    wxAd.errorCb({ errMsg: "ad network err" });
    const showError = await showPromise;
    check(
        showError.code === ErrorCode.CLIENT_AD_ERROR && !!showError.data && showError.data.state === AdPlayState.error
        && showError.message.indexOf("ad network err") >= 0,
        "onError → CLIENT_AD_ERROR 且 state=error",
        showError,
    );

    // show() 首次被拒绝 → 重新 load + show 一次（第二次成功）
    let retryShowCalls = 0;
    wxAd.showImpl = () => {
        retryShowCalls++;
        return retryShowCalls === 1 ? Promise.reject(new Error("not loaded")) : Promise.resolve();
    };
    const loadsBeforeRetry = wxAd.loads;
    showPromise = wxApi.showRewardedVideoAd();
    await new Promise<void>((resolve) => setTimeout(resolve, 10));
    check(wxAd.loads === loadsBeforeRetry + 1, "show() 被拒绝后重新 load 重试", { loads: wxAd.loads });
    wxAd.closeCb({ isEnded: true });
    const retried = await showPromise;
    check(
        retried.code === ErrorCode.SUCCESS && !!retried.data && retried.data.state === AdPlayState.success,
        "重试后正常看完返回 success",
        retried,
    );

    wxAd.showImpl = () => {
        throw new Error("sync show fail");
    };
    const syncFail = await wxApi.showRewardedVideoAd();
    check(
        syncFail.code === ErrorCode.CLIENT_AD_ERROR && syncFail.message.indexOf("sync show fail") >= 0,
        "show() 同步抛错返回 CLIENT_AD_ERROR",
        syncFail,
    );
    wxAd.showImpl = () => Promise.resolve();

    wxApi.reportEvent("wx_evt", { level: 2 });
    check(
        wxEvents.length === 1 && wxEvents[0].event === "wx_evt" && wxEvents[0].data.level === 2,
        "WeChatGameApi.reportEvent 调用 wx.reportEvent",
        wxEvents,
    );

    // 广告位从启动配置读取（/api/client/config 下发的 wechatRewardedVideoAdUnitId）
    server.reset();
    const savedConfig = server.configConfig;
    server.configConfig = { wechatRewardedVideoAdUnitId: "adunit-wx-config" };
    const wxCfgApi = new WeChatGameApi({ ...wxBase, deviceId: "d-wx-cfg" });
    const cfgResult = await wxCfgApi.loadClientConfig();
    const cfgPreload = await wxCfgApi.preloadRewardedVideoAd();
    check(cfgResult.code === ErrorCode.SUCCESS && cfgPreload.code === ErrorCode.SUCCESS, "微信使用配置下发的广告位加载成功", cfgPreload);
    check(
        wxCreated[wxCreated.length - 1].adUnitId === "adunit-wx-config",
        "微信广告位缺省读取启动配置 wechatRewardedVideoAdUnitId",
        wxCreated,
    );
    server.configConfig = savedConfig;
    delete g.wx;

    // ---- 抖音小游戏 ----
    const dyCreated: any[] = [];
    const dyEvents: Array<{ event: string; data: any }> = [];
    const dyAd = new FakeRewardedAd();
    g.tt = {
        createRewardedVideoAd: (opts: any) => {
            dyCreated.push(opts);
            return dyAd;
        },
        reportAnalytics: (event: string, data: any) => {
            dyEvents.push({ event, data });
        },
    };

    const dyApi = new DouyinGameApi({
        bootstrapUrl: server.origin,
        platform: "android",
        deviceId: "d-dy-ad",
        transport: new NodeHttpTransport(),
        storage: new MemoryStorage(),
        rewardedVideoAdUnitId: "adunit-dy-test",
    });
    const dyPre = await dyApi.preloadRewardedVideoAd();
    check(
        dyPre.code === ErrorCode.SUCCESS && dyCreated.length === 1 && dyCreated[0].adUnitId === "adunit-dy-test" && dyAd.loads === 1,
        "抖音预加载：按广告位创建实例并调用 load()",
        dyCreated,
    );
    showPromise = dyApi.showRewardedVideoAd();
    dyAd.closeCb({ isEnded: true });
    const dyDone = await showPromise;
    check(
        dyDone.code === ErrorCode.SUCCESS && !!dyDone.data && dyDone.data.state === AdPlayState.success,
        "抖音 onClose({isEnded:true}) → AdPlayState.success",
        dyDone,
    );
    showPromise = dyApi.showRewardedVideoAd();
    dyAd.errorCb({ errMsg: "dy ad error" });
    const dyErr = await showPromise;
    check(
        dyErr.code === ErrorCode.CLIENT_AD_ERROR && !!dyErr.data && dyErr.data.state === AdPlayState.error,
        "抖音 onError → CLIENT_AD_ERROR 且 state=error",
        dyErr,
    );
    dyApi.reportEvent("dy_evt", { gold: 10 });
    check(
        dyEvents.length === 1 && dyEvents[0].event === "dy_evt" && dyEvents[0].data.gold === 10,
        "DouyinGameApi.reportEvent 调用 tt.reportAnalytics",
        dyEvents,
    );
    delete g.tt;

    // 清理后回到无 wx/tt 环境：再次调用应安全返回不支持
    const afterCleanup = await wxApi.showRewardedVideoAd();
    check(afterCleanup.code === ErrorCode.CLIENT_NOT_SUPPORTED, "清理 wx 后调用安全返回 CLIENT_NOT_SUPPORTED", afterCleanup);
}

// ---------------------------------------------------------------------------
async function main(): Promise<void> {
    testHash();
    testSigner();
    testEnv();
    testSessionStore();

    const server = new FakeGameService();
    await server.start();
    try {
        await testPasswordLoginFlow(server);
        await testModeDispatch(server);
        await testNetworkErrors(server);
        await testServerDomainSwitch(server);
        await testPlatformCapabilities(server);
        await testMiniGameAdapters(server);
    } finally {
        await server.stop();
    }

    console.log(`\n================ SDK 模块验证结果：PASS ${passCount} / FAIL ${failCount} ================`);
    if (failCount > 0) {
        process.exitCode = 1;
    }
}

main().catch((e) => {
    console.error("验证脚本异常:", e);
    process.exitCode = 1;
});
