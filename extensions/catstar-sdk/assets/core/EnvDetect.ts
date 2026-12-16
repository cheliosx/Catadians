import { LoginMode } from "./LoginTypes";

/**
 * 环境判定（纯函数，输入为运行环境快照，便于 Node 测试）。
 */

export interface LoginEnvSnapshot {
    /** 是否为开发/测试环境（Cocos 的 cc/env DEV：编辑器预览、浏览器预览、调试包） */
    isDev: boolean;
    /** 是否运行在微信小游戏 */
    isWechatGame: boolean;
    /** 是否运行在抖音小游戏 */
    isByteDanceMiniGame: boolean;
    /** 强制指定登录方式（调试用），优先级最高 */
    forceMode?: LoginMode | null;
}

/**
 * 根据当前环境选择登录方式：
 * - 测试环境（DEV）：账号密码登录，弹出账号密码登录界面；
 * - 微信小游戏：wx.login 授权 code → /api/auth/login/wechat；
 * - 抖音小游戏：tt.login 授权 code → /api/auth/login/douyin；
 * - 其他平台（Web / 桌面等非小游戏）：账号密码登录。
 */
export function resolveLoginMode(env: LoginEnvSnapshot): LoginMode {
    if (env.forceMode) {
        return env.forceMode;
    }
    if (env.isDev) {
        return "password";
    }
    if (env.isWechatGame) {
        return "wechat_mini";
    }
    if (env.isByteDanceMiniGame) {
        return "douyin_mini";
    }
    return "password";
}

export function isMiniGameMode(mode: LoginMode): boolean {
    return mode === "wechat_mini" || mode === "douyin_mini";
}

export interface PlatformSnapshot {
    /** 是否浏览器环境（Cocos sys.isBrowser，编辑器/浏览器预览为 true） */
    isBrowser: boolean;
    /** 操作系统枚举字符串（Cocos sys.os：iOS / Android / Windows / OS X / Linux / OHOS / Unknown） */
    os: string;
}

/** 映射为 /api/client/config 的 platform 字段（web / android / ios / windows / macos / linux / harmonyos）。 */
export function resolvePlatformName(env: PlatformSnapshot): string {
    if (env.isBrowser) {
        return "web";
    }
    switch (env.os) {
        case "Android":
            return "android";
        case "iOS":
        case "IOS":
            return "ios";
        case "OHOS":
            return "harmonyos";
        case "Windows":
            return "windows";
        case "OS X":
        case "macOS":
        case "MACOS":
            return "macos";
        case "Linux":
            return "linux";
        default:
            return "web";
    }
}
