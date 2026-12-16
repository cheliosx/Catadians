import { LoginResponse } from "./LoginTypes";

/**
 * 登录态持久化。存储实现注入（Cocos 里传 sys.localStorage，Node 仿真测试传内存实现）。
 */

export interface KeyValueStorage {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}

export const SESSION_STORAGE_KEY = "catstar.login.session";
export const DEVICE_ID_STORAGE_KEY = "catstar.login.deviceId";

/** 校验会话字段完整且未过期（expiresAt 为毫秒时间戳，<=0 视为不过期）。 */
export function isSessionValid(session: LoginResponse | null, now: number = Date.now()): boolean {
    if (!session) {
        return false;
    }
    if (
        typeof session.accountId !== "string"
        || typeof session.accessId !== "string"
        || typeof session.secret !== "string"
        || session.accessId.length === 0
        || session.secret.length === 0
    ) {
        return false;
    }
    if (typeof session.expiresAt === "number" && session.expiresAt > 0 && session.expiresAt <= now) {
        return false;
    }
    return true;
}

/** 解析并校验存储中的会话 JSON；格式错误或已过期返回 null。 */
export function parseSession(raw: string | null, now: number = Date.now()): LoginResponse | null {
    if (!raw) {
        return null;
    }
    let parsed: any;
    try {
        parsed = JSON.parse(raw);
    } catch (e) {
        return null;
    }
    if (!parsed || typeof parsed !== "object") {
        return null;
    }
    const session: LoginResponse = {
        accountId: String(parsed.accountId === undefined || parsed.accountId === null ? "" : parsed.accountId),
        accessId: typeof parsed.accessId === "string" ? parsed.accessId : "",
        secret: typeof parsed.secret === "string" ? parsed.secret : "",
        channel: typeof parsed.channel === "string" ? parsed.channel : "",
        nickname: typeof parsed.nickname === "string" ? parsed.nickname : "",
        avatar: typeof parsed.avatar === "string" ? parsed.avatar : "",
        expiresAt: typeof parsed.expiresAt === "number" ? parsed.expiresAt : 0,
        newUser: parsed.newUser === true,
    };
    return isSessionValid(session, now) ? session : null;
}

export class SessionStore {
    private readonly storage: KeyValueStorage;
    private readonly key: string;

    constructor(storage: KeyValueStorage, key: string = SESSION_STORAGE_KEY) {
        this.storage = storage;
        this.key = key;
    }

    public save(session: LoginResponse): void {
        try {
            this.storage.setItem(this.key, JSON.stringify(session));
        } catch (e) {
            // 存储不可用（隐私模式 / 配额已满）时不影响内存中的登录态
        }
    }

    public load(now: number = Date.now()): LoginResponse | null {
        let raw: string | null = null;
        try {
            raw = this.storage.getItem(this.key);
        } catch (e) {
            return null;
        }
        return parseSession(raw, now);
    }

    public clear(): void {
        try {
            this.storage.removeItem(this.key);
        } catch (e) {
            // 忽略存储异常
        }
    }
}

const HEX = "0123456789abcdef";

/** 生成客户端设备标识（32 位十六进制）。 */
export function createDeviceId(rand: () => number = Math.random): string {
    let id = "";
    for (let i = 0; i < 32; i++) {
        id += HEX.charAt(Math.floor(rand() * 16));
    }
    return id;
}

/** 读取或生成并持久化设备标识，用于 /api/client/config 的 deviceId 字段。 */
export function getOrCreateDeviceId(
    storage: KeyValueStorage,
    key: string = DEVICE_ID_STORAGE_KEY,
    rand: () => number = Math.random,
): string {
    let deviceId: string | null = null;
    try {
        deviceId = storage.getItem(key);
    } catch (e) {
        deviceId = null;
    }
    if (deviceId) {
        return deviceId;
    }
    deviceId = createDeviceId(rand);
    try {
        storage.setItem(key, deviceId);
    } catch (e) {
        // 忽略存储异常，返回本次生成的标识
    }
    return deviceId;
}
