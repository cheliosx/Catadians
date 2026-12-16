import {
    _decorator,
    BlockInputEvents,
    Button,
    Canvas,
    Color,
    Component,
    director,
    EditBox,
    Graphics,
    HorizontalTextAlignment,
    Label,
    Node,
    UITransform,
    VerticalTextAlignment,
    view,
} from "cc";
import { ApiResult, clientFail, ErrorCode, LoginResponse } from "../core/LoginTypes";

const { ccclass } = _decorator;

/** 登录界面选项：由 Sdk 注入实际的登录/注册请求实现与服务器信息。 */
export interface LoginPanelOptions {
    /** 挂载父节点（默认取当前场景 Canvas） */
    parent?: Node | null;
    /** 副标题，默认「测试环境 · 账号密码登录」 */
    subtitle?: string;
    /** 面板底部展示的服务器信息（例如当前 baseUrl） */
    serverInfo?: () => string;
    /** 登录请求：POST /api/auth/login/password */
    onLogin: (username: string, password: string) => Promise<ApiResult<LoginResponse>>;
    /** 注册请求：POST /api/auth/register（不传则不显示注册按钮） */
    onRegister?: (username: string, password: string) => Promise<ApiResult<LoginResponse>>;
}

const COLOR_MASK = new Color(0, 0, 0, 170);
const COLOR_PANEL_BG = new Color(26, 30, 46, 250);
const COLOR_PANEL_BORDER = new Color(96, 120, 178, 255);
const COLOR_INPUT_BG = new Color(16, 19, 30, 255);
const COLOR_INPUT_BORDER = new Color(78, 96, 134, 255);
const COLOR_TITLE = new Color(255, 255, 255, 255);
const COLOR_SUBTITLE = new Color(170, 184, 214, 255);
const COLOR_TEXT = new Color(240, 244, 255, 255);
const COLOR_PLACEHOLDER = new Color(118, 128, 154, 255);
const COLOR_TIP_INFO = new Color(255, 190, 110, 255);
const COLOR_TIP_ERROR = new Color(255, 112, 102, 255);
const COLOR_BTN_PRIMARY = new Color(64, 132, 235, 255);
const COLOR_BTN_PRIMARY_BORDER = new Color(120, 178, 255, 255);
const COLOR_BTN_SECONDARY = new Color(54, 62, 86, 255);
const COLOR_BTN_SECONDARY_BORDER = new Color(104, 118, 154, 255);
const COLOR_FOOTER = new Color(130, 140, 168, 255);

const PANEL_WIDTH = 620;
const PANEL_HEIGHT = 860;
const INPUT_WIDTH = 480;
const INPUT_HEIGHT = 88;
const BUTTON_WIDTH = 480;
const USERNAME_PATTERN = /^[A-Za-z0-9_]{4,32}$/;

/**
 * 测试环境账号密码登录界面（纯代码构建的占位 UI，不依赖预制体与美术资源）。
 *
 * 用法：
 *   const result = await LoginPanel.open({ onLogin, onRegister, serverInfo });
 * 登录/注册成功时 resolve 成功结果并销毁自身；界面被外部销毁时 resolve CLIENT_CANCELLED。
 * 当前场景需要存在 Canvas（UI 渲染根节点）。
 */
@ccclass("LoginPanel")
export class LoginPanel extends Component {
    private _options: LoginPanelOptions;
    private _resolve: ((result: ApiResult<LoginResponse>) => void) | null = null;
    private _accountBox: EditBox | null = null;
    private _passwordBox: EditBox | null = null;
    private _tipLabel: Label | null = null;
    private _loginButton: Button | null = null;
    private _registerButton: Button | null = null;
    private _busy = false;

    /**
     * 打开登录界面并等待登录结果。
     * @returns 登录/注册成功结果；找不到 Canvas 或界面被销毁时返回失败结果
     */
    public static open(options: LoginPanelOptions): Promise<ApiResult<LoginResponse>> {
        const scene = director.getScene();
        if (!scene) {
            return Promise.resolve(clientFail<LoginResponse>(ErrorCode.CLIENT_NO_CANVAS, "当前没有运行中的场景"));
        }
        const canvasNode = options.parent || LoginPanel.findCanvasNode(scene);
        if (!canvasNode) {
            return Promise.resolve(clientFail<LoginResponse>(ErrorCode.CLIENT_NO_CANVAS, "当前场景缺少 Canvas，无法弹出登录界面"));
        }
        const host = new Node("LoginPanel");
        host.layer = canvasNode.layer;
        host.parent = canvasNode;
        const panel = host.addComponent(LoginPanel);
        return panel.setup(options, canvasNode);
    }

    private static findCanvasNode(scene: any): Node | null {
        const canvas = scene.getComponentInChildren(Canvas);
        if (canvas && canvas.node && canvas.node.isValid) {
            return canvas.node;
        }
        return scene.getChildByName ? scene.getChildByName("Canvas") : null;
    }

    private setup(options: LoginPanelOptions, canvasNode: Node): Promise<ApiResult<LoginResponse>> {
        this._options = options;
        this.build(canvasNode);
        return new Promise<ApiResult<LoginResponse>>((resolve) => {
            this._resolve = resolve;
        });
    }

    protected onDestroy(): void {
        const resolve = this._resolve;
        this._resolve = null;
        if (resolve) {
            resolve(clientFail<LoginResponse>(ErrorCode.CLIENT_CANCELLED, "登录界面已关闭"));
        }
    }

    // -----------------------------------------------------------------------
    // UI 构建
    // -----------------------------------------------------------------------
    private build(canvasNode: Node): void {
        const canvasUi = canvasNode.getComponent(UITransform);
        const visible = view.getVisibleSize();
        const width = canvasUi && canvasUi.width > 0 ? canvasUi.width : visible.width;
        const height = canvasUi && canvasUi.height > 0 ? canvasUi.height : visible.height;

        const host = this.node;
        const hostUi = host.addComponent(UITransform);
        hostUi.setContentSize(width, height);

        // 全屏遮罩：半透明底 + 拦截下层次点击
        const dim = this.createNode("Dim", host, width, height, 0, 0);
        this.paintBox(dim, width, height, COLOR_MASK, null, 0);
        dim.addComponent(BlockInputEvents);

        // 面板底框
        const box = this.createNode("Box", host, PANEL_WIDTH, PANEL_HEIGHT, 0, 0);
        this.paintBox(box, PANEL_WIDTH, PANEL_HEIGHT, COLOR_PANEL_BG, COLOR_PANEL_BORDER, 18);

        // 标题 / 副标题
        this.createLabel(box, "Title", "猫星人", 46, COLOR_TITLE, 0, 372, 520, 60, { bold: true });
        this.createLabel(
            box,
            "Subtitle",
            this._options.subtitle || "测试环境 · 账号密码登录",
            26,
            COLOR_SUBTITLE,
            0,
            314,
            540,
            38,
        );

        // 账号 / 密码输入框
        this._accountBox = this.createEditBox(box, "AccountInput", "请输入账号", 0, 200, false);
        this._passwordBox = this.createEditBox(box, "PasswordInput", "请输入密码", 0, 82, true);

        // 提示信息（错误/进行中）
        this._tipLabel = this.createLabel(box, "Tip", "", 24, COLOR_TIP_INFO, 0, 4, 540, 64, { wrap: true });

        // 登录 / 注册按钮
        this._loginButton = this.createButton(
            box,
            "LoginButton",
            "登 录",
            BUTTON_WIDTH,
            96,
            0,
            -88,
            COLOR_BTN_PRIMARY,
            COLOR_BTN_PRIMARY_BORDER,
            () => this.submit(false),
        );
        if (this._options.onRegister) {
            this._registerButton = this.createButton(
                box,
                "RegisterButton",
                "注册并登录",
                BUTTON_WIDTH,
                84,
                0,
                -196,
                COLOR_BTN_SECONDARY,
                COLOR_BTN_SECONDARY_BORDER,
                () => this.submit(true),
            );
        }

        // 服务器信息与底部说明
        const serverText = this._options.serverInfo ? this._options.serverInfo() : "";
        this.createLabel(box, "ServerInfo", `服务器: ${serverText}`, 22, COLOR_SUBTITLE, 0, -292, 560, 34, { shrink: true });
        this.createLabel(box, "Footer", "首次使用请先注册；账号 4-32 位字母/数字/下划线，密码 6-32 位", 20, COLOR_FOOTER, 0, -344, 560, 32, { shrink: true });
    }

    private createNode(name: string, parent: Node, width: number, height: number, x: number, y: number): Node {
        const node = new Node(name);
        node.layer = parent.layer;
        const ui = node.addComponent(UITransform);
        ui.setContentSize(width, height);
        node.parent = parent;
        node.setPosition(x, y, 0);
        return node;
    }

    /** 在已入场景的节点上绘制矩形（可选圆角与描边）。 */
    private paintBox(node: Node, width: number, height: number, fill: Color, border: Color | null, radius: number): void {
        const graphics = node.getComponent(Graphics) || node.addComponent(Graphics);
        graphics.clear();
        graphics.fillColor = fill;
        if (radius > 0) {
            graphics.roundRect(-width / 2, -height / 2, width, height, radius);
        } else {
            graphics.rect(-width / 2, -height / 2, width, height);
        }
        graphics.fill();
        if (border) {
            graphics.lineWidth = 3;
            graphics.strokeColor = border;
            if (radius > 0) {
                graphics.roundRect(-width / 2, -height / 2, width, height, radius);
            } else {
                graphics.rect(-width / 2, -height / 2, width, height);
            }
            graphics.stroke();
        }
    }

    private createLabel(
        parent: Node,
        name: string,
        text: string,
        fontSize: number,
        color: Color,
        x: number,
        y: number,
        width: number,
        height: number,
        opts?: { bold?: boolean; wrap?: boolean; shrink?: boolean },
    ): Label {
        const node = this.createNode(name, parent, width, height, x, y);
        const label = node.addComponent(Label);
        label.string = text;
        label.fontSize = fontSize;
        label.lineHeight = Math.ceil(fontSize * 1.3);
        label.color = color;
        label.horizontalAlign = HorizontalTextAlignment.CENTER;
        label.verticalAlign = VerticalTextAlignment.CENTER;
        label.enableWrapText = !!opts?.wrap;
        label.overflow = opts?.shrink ? Label.Overflow.SHRINK : Label.Overflow.CLAMP;
        if (opts?.bold) {
            label.isBold = true;
        }
        return label;
    }

    /** 构建一行输入框：外层圆角底框 + 内层 EditBox（引擎自动创建 TEXT_LABEL / PLACEHOLDER_LABEL）。 */
    private createEditBox(parent: Node, name: string, placeholder: string, x: number, y: number, isPassword: boolean): EditBox {
        const row = this.createNode(`${name}Row`, parent, INPUT_WIDTH, INPUT_HEIGHT, x, y);
        this.paintBox(row, INPUT_WIDTH, INPUT_HEIGHT, COLOR_INPUT_BG, COLOR_INPUT_BORDER, 10);

        const boxNode = this.createNode(name, row, INPUT_WIDTH - 32, INPUT_HEIGHT - 14, 0, 0);
        const editBox = boxNode.addComponent(EditBox);
        editBox.maxLength = 32;
        editBox.inputMode = EditBox.InputMode.SINGLE_LINE;
        editBox.inputFlag = isPassword ? EditBox.InputFlag.PASSWORD : EditBox.InputFlag.SENSITIVE;
        editBox.placeholder = placeholder;
        editBox.string = "";

        // 运行时由引擎创建的标签默认锚点为 (0.5, 0.5)，与 EditBox 定位逻辑要求的左上锚点 (0, 1) 不一致，这里手动对齐
        const labels: Array<Label | null> = [editBox.textLabel, editBox.placeholderLabel];
        for (let i = 0; i < labels.length; i++) {
            const label = labels[i];
            if (!label) {
                continue;
            }
            const ui = label.node.getComponent(UITransform);
            if (ui) {
                ui.setAnchorPoint(0, 1);
            }
            label.fontSize = 30;
            label.lineHeight = 38;
            label.horizontalAlign = HorizontalTextAlignment.LEFT;
            label.verticalAlign = VerticalTextAlignment.CENTER;
            label.overflow = Label.Overflow.CLAMP;
            label.enableWrapText = false;
            label.color = i === 0 ? COLOR_TEXT : COLOR_PLACEHOLDER;
        }
        return editBox;
    }

    private createButton(
        parent: Node,
        name: string,
        text: string,
        width: number,
        height: number,
        x: number,
        y: number,
        fill: Color,
        border: Color,
        onClick: () => void,
    ): Button {
        const node = this.createNode(name, parent, width, height, x, y);
        this.paintBox(node, width, height, fill, border, 12);
        const button = node.addComponent(Button);
        button.transition = Button.Transition.NONE;
        this.createLabel(node, `${name}Label`, text, 32, COLOR_TITLE, 0, 0, width - 40, height, { bold: true });
        node.on(Button.EventType.CLICK, onClick, this);
        return button;
    }

    // -----------------------------------------------------------------------
    // 交互
    // -----------------------------------------------------------------------
    private setTip(text: string, isError: boolean): void {
        if (!this._tipLabel || !this._tipLabel.isValid) {
            return;
        }
        this._tipLabel.string = text || "";
        this._tipLabel.color = isError ? COLOR_TIP_ERROR : COLOR_TIP_INFO;
    }

    private setBusy(busy: boolean): void {
        this._busy = busy;
        if (this._loginButton && this._loginButton.isValid) {
            this._loginButton.interactable = !busy;
        }
        if (this._registerButton && this._registerButton.isValid) {
            this._registerButton.interactable = !busy;
        }
    }

    private async submit(isRegister: boolean): Promise<void> {
        if (this._busy) {
            return;
        }
        const account = this._accountBox ? this._accountBox.string.trim() : "";
        const password = this._passwordBox ? this._passwordBox.string : "";

        if (!account) {
            this.setTip("请输入账号", true);
            return;
        }
        if (!password) {
            this.setTip("请输入密码", true);
            return;
        }
        if (isRegister) {
            if (!USERNAME_PATTERN.test(account)) {
                this.setTip("账号需为 4-32 位字母、数字或下划线", true);
                return;
            }
            if (password.length < 6 || password.length > 32) {
                this.setTip("密码长度需为 6-32 位", true);
                return;
            }
        }

        this.setBusy(true);
        this.setTip(isRegister ? "正在注册..." : "正在登录...", false);

        const handler = isRegister ? this._options.onRegister : this._options.onLogin;
        let result: ApiResult<LoginResponse>;
        try {
            result = handler
                ? await handler(account, password)
                : clientFail<LoginResponse>(ErrorCode.PARAM_INVALID, "未配置该登录操作");
        } catch (e) {
            const message = e && (e as any).message ? String((e as any).message) : "请求异常";
            result = clientFail<LoginResponse>(ErrorCode.CLIENT_NETWORK_ERROR, message);
        }

        if (!this.node || !this.node.isValid) {
            return;
        }
        if (result && result.code === ErrorCode.SUCCESS) {
            this.finish(result);
            return;
        }
        this.setBusy(false);
        const action = isRegister ? "注册失败" : "登录失败";
        const reason = result ? (result.message || `错误码 ${result.code}`) : "未知错误";
        this.setTip(`${action}: ${reason}`, true);
    }

    private finish(result: ApiResult<LoginResponse>): void {
        const resolve = this._resolve;
        this._resolve = null;
        if (this.node && this.node.isValid) {
            this.node.destroy();
        }
        if (resolve) {
            resolve(result);
        }
    }
}
