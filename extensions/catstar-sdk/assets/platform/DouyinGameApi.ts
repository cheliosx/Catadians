import {
    AdPlayState,
    AdResult,
    ApiResult,
    clientFail,
    ErrorCode,
    LoginResponse,
    PayOrder,
    PayResult,
    PlatformApi,
    PlatformApiOptions,
} from "../core";
import { requestDouyinLoginCode } from "./MiniGameAuth";

declare const tt: any;

export interface DouyinGameApiOptions extends Omit<PlatformApiOptions, "mode"> {
    /** tt.login 取 code 的实现（默认 MiniGameAuth.requestDouyinLoginCode，测试可注入） */
    requestDouyinCode?: () => Promise<{ code: string; anonymousCode?: string }>;
    /** 激励视频广告位 id；缺省依次读启动配置 douyinRewardedVideoAdUnitId / rewardedVideoAdUnitId */
    rewardedVideoAdUnitId?: string;
}

/**
 * 抖音小游戏平台实现：
 * - 登录：tt.login 取 code（与 anonymousCode）→ POST /api/auth/login/douyin；
 * - 看广告：tt.createRewardedVideoAd 播放激励视频（onClose 判断 isEnded）；
 * - 充值：占位（待接入抖音小游戏支付与服务端订单校验）；
 * - 埋点：tt.reportAnalytics。
 */
export class DouyinGameApi extends PlatformApi {
    public readonly platformName = "douyin_mini";

    private readonly options: DouyinGameApiOptions;
    private _rewardedAd: any = null;
    private _adUnitId = "";
    private _adPending: ((result: ApiResult<AdResult>) => void) | null = null;

    constructor(options: DouyinGameApiOptions) {
        super({ ...options, mode: "douyin_mini" });
        this.options = options;
    }

    // -----------------------------------------------------------------------
    // 登录
    // -----------------------------------------------------------------------
    protected async performLogin(): Promise<ApiResult<LoginResponse>> {
        let code = "";
        let anonymousCode: string | undefined;
        try {
            const fetcher = this.options.requestDouyinCode || requestDouyinLoginCode;
            const auth = await fetcher();
            code = auth && auth.code ? auth.code : "";
            anonymousCode = auth ? auth.anonymousCode : undefined;
        } catch (e) {
            return clientFail<LoginResponse>(ErrorCode.THIRD_PARTY_LOGIN_FAILED, messageOf(e) || "抖音登录失败");
        }
        if (!code) {
            return clientFail<LoginResponse>(ErrorCode.THIRD_PARTY_LOGIN_FAILED, "抖音登录未返回 code");
        }
        return this.loginDouyin(code, anonymousCode);
    }

    // -----------------------------------------------------------------------
    // 激励视频广告
    // -----------------------------------------------------------------------
    public preloadRewardedVideoAd(): Promise<ApiResult<void>> {
        const ad = this.ensureRewardedAd();
        if (!ad) {
            return Promise.resolve(clientFail<void>(ErrorCode.CLIENT_NOT_SUPPORTED, this.adUnavailableMessage()));
        }
        if (typeof ad.load === "function") {
            try {
                const ret = ad.load();
                if (ret && typeof ret.then === "function") {
                    return ret
                        .then(() => ({ code: ErrorCode.SUCCESS, message: "ok", data: null, timestamp: Date.now() }))
                        .catch((err: any) => clientFail<void>(
                            ErrorCode.CLIENT_AD_ERROR,
                            "激励视频预加载失败: " + formatError(err),
                        ));
                }
            } catch (e) {
                return Promise.resolve(clientFail<void>(ErrorCode.CLIENT_AD_ERROR, "激励视频预加载失败: " + formatError(e)));
            }
        }
        return Promise.resolve({ code: ErrorCode.SUCCESS, message: "ok", data: null, timestamp: Date.now() });
    }

    public showRewardedVideoAd(): Promise<ApiResult<AdResult>> {
        if (this._adPending) {
            return Promise.resolve(adError(ErrorCode.CLIENT_AD_BUSY, "广告正在播放中"));
        }
        const ad = this.ensureRewardedAd();
        if (!ad) {
            return Promise.resolve(adError(ErrorCode.CLIENT_NOT_SUPPORTED, this.adUnavailableMessage()));
        }
        return new Promise<ApiResult<AdResult>>((resolve) => {
            this._adPending = resolve;
            try {
                const ret = ad.show();
                if (ret && typeof ret.catch === "function") {
                    ret.catch(() => {
                        if (typeof ad.load !== "function") {
                            this.failPendingAd("激励视频广告展示失败");
                            return;
                        }
                        ad.load()
                            .then(() => {
                                const retry = ad.show();
                                if (retry && typeof retry.catch === "function") {
                                    retry.catch((err: any) => this.failPendingAd("激励视频广告展示失败: " + formatError(err)));
                                }
                            })
                            .catch((err: any) => this.failPendingAd("激励视频广告加载失败: " + formatError(err)));
                    });
                }
            } catch (e) {
                this.failPendingAd("激励视频广告展示失败: " + formatError(e));
            }
        });
    }

    // -----------------------------------------------------------------------
    // 充值 / 埋点
    // -----------------------------------------------------------------------
    /**
     * 充值（占位）：待接入抖音小游戏支付与服务端订单校验后，在此替换为真实流程。
     */
    public pay(_order: PayOrder): Promise<ApiResult<PayResult>> {
        return Promise.resolve(clientFail<PayResult>(ErrorCode.CLIENT_NOT_SUPPORTED, "抖音小游戏充值暂未接入"));
    }

    public reportEvent(event: string, data?: Record<string, any>): void {
        const t = getTt();
        if (t && typeof t.reportAnalytics === "function") {
            try {
                t.reportAnalytics(event, data || {});
            } catch (e) {
                // 埋点失败不影响业务
            }
        }
    }

    private resolveAdUnitId(): string {
        if (this.options.rewardedVideoAdUnitId) {
            return this.options.rewardedVideoAdUnitId;
        }
        return (
            this.getConfigValue<string>("douyinRewardedVideoAdUnitId")
            || this.getConfigValue<string>("rewardedVideoAdUnitId")
            || ""
        );
    }

    private adUnavailableMessage(): string {
        const t = getTt();
        if (!t || typeof t.createRewardedVideoAd !== "function") {
            return "当前环境不支持抖音激励视频广告";
        }
        if (!this.resolveAdUnitId()) {
            return "未配置激励视频广告位 adUnitId";
        }
        return "抖音激励视频广告不可用";
    }

    private ensureRewardedAd(): any | null {
        const t = getTt();
        if (!t || typeof t.createRewardedVideoAd !== "function") {
            return null;
        }
        const adUnitId = this.resolveAdUnitId();
        if (!adUnitId) {
            return null;
        }
        if (!this._rewardedAd || this._adUnitId !== adUnitId) {
            const ad = t.createRewardedVideoAd({ adUnitId });
            this._rewardedAd = ad;
            this._adUnitId = adUnitId;
            this.bindRewardedAd(ad);
        }
        return this._rewardedAd;
    }

    private bindRewardedAd(ad: any): void {
        if (typeof ad.onClose === "function") {
            ad.onClose((res: any) => {
                const pending = this._adPending;
                this._adPending = null;
                if (!pending) {
                    return;
                }
                const isEnded = !res || res.isEnded === undefined || res.isEnded === true;
                pending({
                    code: ErrorCode.SUCCESS,
                    message: "ok",
                    data: { state: isEnded ? AdPlayState.success : AdPlayState.fail },
                    timestamp: Date.now(),
                });
            });
        }
        if (typeof ad.onError === "function") {
            ad.onError((err: any) => {
                const pending = this._adPending;
                this._adPending = null;
                if (pending) {
                    pending(adError(ErrorCode.CLIENT_AD_ERROR, "激励视频广告错误: " + formatError(err)));
                }
            });
        }
    }

    private failPendingAd(message: string): void {
        const pending = this._adPending;
        this._adPending = null;
        if (pending) {
            pending(adError(ErrorCode.CLIENT_AD_ERROR, message));
        }
    }
}

function getTt(): any {
    return typeof tt !== "undefined" ? tt : null;
}

function adError(code: number, message: string): ApiResult<AdResult> {
    return clientFail<AdResult>(code, message, { state: AdPlayState.error });
}

function formatError(err: any): string {
    if (!err) {
        return "未知错误";
    }
    if (typeof err === "string") {
        return err;
    }
    return err.errMsg ? String(err.errMsg) : (err.message ? String(err.message) : String(err));
}

function messageOf(e: any): string {
    if (!e) {
        return "";
    }
    if (typeof e === "string") {
        return e;
    }
    return e.message ? String(e.message) : String(e);
}
