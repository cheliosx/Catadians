/**
 * 小游戏平台授权（微信 wx.login / 抖音 tt.login）。
 * 只在对应小游戏运行时调用；用 typeof 守卫避免在编辑器/浏览器里直接引用未定义全局。
 */

declare const wx: any;
declare const tt: any;

export interface WechatAuthCode {
    code: string;
}

export interface DouyinAuthCode {
    code: string;
    anonymousCode?: string;
}

function formatError(err: any): string {
    if (!err) {
        return "未知错误";
    }
    if (typeof err === "string") {
        return err;
    }
    if (err.errMsg) {
        return String(err.errMsg);
    }
    if (err.message) {
        return String(err.message);
    }
    try {
        return JSON.stringify(err);
    } catch (e) {
        return String(err);
    }
}

/** 微信小游戏：wx.login 获取一次性登录凭证 code。 */
export function requestWechatLoginCode(): Promise<WechatAuthCode> {
    return new Promise<WechatAuthCode>((resolve, reject) => {
        if (typeof wx === "undefined" || !wx || typeof wx.login !== "function") {
            reject(new Error("当前环境不支持微信登录 wx.login"));
            return;
        }
        wx.login({
            success(res: any) {
                if (res && res.code) {
                    resolve({ code: String(res.code) });
                } else {
                    reject(new Error("微信登录未返回 code"));
                }
            },
            fail(err: any) {
                reject(new Error("微信登录失败: " + formatError(err)));
            },
        });
    });
}

/** 抖音小游戏：tt.login 获取一次性登录凭证 code 与 anonymousCode。 */
export function requestDouyinLoginCode(): Promise<DouyinAuthCode> {
    return new Promise<DouyinAuthCode>((resolve, reject) => {
        if (typeof tt === "undefined" || !tt || typeof tt.login !== "function") {
            reject(new Error("当前环境不支持抖音登录 tt.login"));
            return;
        }
        tt.login({
            force: false,
            success(res: any) {
                if (res && res.code) {
                    const result: DouyinAuthCode = { code: String(res.code) };
                    if (res.anonymousCode) {
                        result.anonymousCode = String(res.anonymousCode);
                    }
                    resolve(result);
                } else {
                    reject(new Error("抖音登录未返回 code"));
                }
            },
            fail(err: any) {
                reject(new Error("抖音登录失败: " + formatError(err)));
            },
        });
    });
}
