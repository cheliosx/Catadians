import { hmacSha256Hex } from "./Sha256";

/**
 * JavaGameService 签名头生成（对齐 SignatureVerifier）。
 *
 * 签名原文：
 *   METHOD + "\n" + 请求路径(含查询串) + "\n" + accessId + "\n" + timestamp + "\n" + nonce
 * 签名算法：HMAC-SHA256，密钥为登录返回的 secret，输出十六进制小写。
 */
export interface SignInput {
    method: string;
    /** 请求路径（含查询串），必须与实际发送的 URL 路径一致 */
    pathWithQuery: string;
    accessId: string;
    secret: string;
    /** 毫秒时间戳，不传取 Date.now() */
    timestamp?: number;
    /** 8-64 位随机串，不传自动生成 */
    nonce?: string;
}

export interface SignedHeaders {
    "X-Access-Id": string;
    "X-Timestamp": string;
    "X-Nonce": string;
    "X-Sign": string;
    [key: string]: string;
}

const HEX = "0123456789abcdef";

/** 生成 8-64 位十六进制随机串（默认 24 位），满足服务端 nonce 长度约束。 */
export function createNonce(length: number = 24): string {
    let nonce = "";
    for (let i = 0; i < length; i++) {
        nonce += HEX.charAt(Math.floor(Math.random() * 16));
    }
    return nonce;
}

/** 拼装签名原文（METHOD 大写）。 */
export function buildCanonical(
    method: string,
    pathWithQuery: string,
    accessId: string,
    timestamp: number,
    nonce: string,
): string {
    return `${method.toUpperCase()}\n${pathWithQuery}\n${accessId}\n${timestamp}\n${nonce}`;
}

/** 计算签名并生成四个请求头。 */
export function buildSignedHeaders(input: SignInput): SignedHeaders {
    const timestamp = input.timestamp === undefined ? Date.now() : input.timestamp;
    const nonce = input.nonce === undefined ? createNonce() : input.nonce;
    const canonical = buildCanonical(input.method, input.pathWithQuery, input.accessId, timestamp, nonce);
    const sign = hmacSha256Hex(input.secret, canonical);
    return {
        "X-Access-Id": input.accessId,
        "X-Timestamp": String(timestamp),
        "X-Nonce": nonce,
        "X-Sign": sign,
    };
}
