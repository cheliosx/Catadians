import {
    AdPlayState,
    AdResult,
    ApiResult,
    clientFail,
    ErrorCode,
    LoginApi,
    LoginMode,
    LoginResponse,
    PayOrder,
    PayResult,
    PlatformApi,
    PlatformApiOptions,
} from "../core";

/**
 * 账号密码登录界面显示函数：由 Sdk 注入（打开 LoginPanel 并等待登录/注册结果）。
 * H5Api 只依赖该函数，不直接依赖 Cocos UI，便于在 Node 仿真测试中注入假界面。
 */
export type PasswordLoginPresenter = (
    api: LoginApi,
    context: { baseUrl: string; mode: LoginMode },
) => Promise<ApiResult<LoginResponse>>;

export interface H5ApiOptions extends Omit<PlatformApiOptions, "mode"> {
    /** 弹出账号密码登录界面的实现 */
    showPasswordLogin?: PasswordLoginPresenter;
}

/**
 * H5 / 测试环境平台实现（编辑器预览、浏览器预览、调试包等 DEV 环境）：
 * - 登录：弹出账号密码登录界面（LoginPanel），支持登录与注册；
 * - 充值：测试环境模拟支付成功（simulated: true），便于联调支付后流程；
 * - 看广告：模拟激励视频完整播放成功（simulated: true）。
 */
export class H5Api extends PlatformApi {
    public readonly platformName = "h5";
    private readonly presenter?: PasswordLoginPresenter;

    constructor(options: H5ApiOptions) {
        super({ ...options, mode: "password" });
        this.presenter = options.showPasswordLogin;
    }

    protected async performLogin(): Promise<ApiResult<LoginResponse>> {
        if (!this.presenter) {
            return clientFail<LoginResponse>(ErrorCode.CLIENT_NOT_SUPPORTED, "未配置账号密码登录界面");
        }
        return this.presenter(this.loginApi, { baseUrl: this.baseUrl, mode: this.mode });
    }

    public async pay(order: PayOrder): Promise<ApiResult<PayResult>> {
        if (!order || !order.orderId) {
            return clientFail<PayResult>(ErrorCode.PARAM_INVALID, "缺少订单号 orderId");
        }
        if (!order.productId) {
            return clientFail<PayResult>(ErrorCode.PARAM_INVALID, "缺少商品 productId");
        }
        if (typeof order.amount !== "number" || !(order.amount > 0)) {
            return clientFail<PayResult>(ErrorCode.PARAM_INVALID, "充值金额需大于 0");
        }
        const data: PayResult = {
            orderId: order.orderId,
            platform: this.platformName,
            simulated: true,
            raw: order,
        };
        return { code: ErrorCode.SUCCESS, message: "ok", data, timestamp: Date.now() };
    }

    public async preloadRewardedVideoAd(): Promise<ApiResult<void>> {
        return { code: ErrorCode.SUCCESS, message: "ok", data: null, timestamp: Date.now() };
    }

    public async showRewardedVideoAd(): Promise<ApiResult<AdResult>> {
        const data: AdResult = { state: AdPlayState.success, simulated: true };
        return { code: ErrorCode.SUCCESS, message: "ok", data, timestamp: Date.now() };
    }

    public reportEvent(event: string, data?: Record<string, any>): void {
        console.debug("[login][h5] reportEvent", event, data || {});
    }
}
