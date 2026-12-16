/**
 * SDK 模块统一出口。
 * 业务代码通常只需：import { sdk, ErrorCode } from "../../extensions/catstar-sdk/assets";
 */
export * from "./core";
export { Sdk, sdk } from "./Sdk";
export type { SdkOptions } from "./Sdk";
export { LoginPanel } from "./view/LoginPanel";
export type { LoginPanelOptions } from "./view/LoginPanel";
export { requestWechatLoginCode, requestDouyinLoginCode } from "./platform/MiniGameAuth";
export type { WechatAuthCode, DouyinAuthCode } from "./platform/MiniGameAuth";
export { H5Api } from "./platform/H5Api";
export type { H5ApiOptions, PasswordLoginPresenter } from "./platform/H5Api";
export { WeChatGameApi } from "./platform/WeChatGameApi";
export type { WeChatGameApiOptions } from "./platform/WeChatGameApi";
export { DouyinGameApi } from "./platform/DouyinGameApi";
export type { DouyinGameApiOptions } from "./platform/DouyinGameApi";
