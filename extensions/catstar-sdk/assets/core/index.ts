/**
 * 登录核心层统一出口（纯 TS，零 Cocos 依赖）。
 * Cocos 侧（Sdk / LoginPanel）与 Node 仿真测试只从这里引入核心类型。
 */
export * from "./LoginTypes";
export { sha256Hex, hmacSha256Hex, sha256Bytes, utf8Encode } from "./Sha256";
export { buildCanonical, buildSignedHeaders, createNonce } from "./Signer";
export type { SignInput, SignedHeaders } from "./Signer";
export { XhrTransport, HttpTransportError } from "./HttpTransport";
export type { HttpRequest, HttpResponse, HttpTransport } from "./HttpTransport";
export { HttpClient } from "./HttpClient";
export type { HttpClientOptions, RequestOptions, SessionCredentials } from "./HttpClient";
export { LoginApi } from "./LoginApi";
export {
    SessionStore,
    isSessionValid,
    parseSession,
    createDeviceId,
    getOrCreateDeviceId,
    SESSION_STORAGE_KEY,
    DEVICE_ID_STORAGE_KEY,
} from "./SessionStore";
export type { KeyValueStorage } from "./SessionStore";
export { resolveLoginMode, isMiniGameMode, resolvePlatformName } from "./EnvDetect";
export type { LoginEnvSnapshot, PlatformSnapshot } from "./EnvDetect";
export { LoginClient, DEFAULT_APP_VERSION, DEFAULT_LOGIN_SERVER_URL } from "./LoginClient";
export type { LoginClientOptions } from "./LoginClient";
export { PlatformApi } from "./PlatformApi";
export type { IPlatformApi, PlatformApiOptions } from "./PlatformApi";
