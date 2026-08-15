# 灵境 · 角色对话试用版

一个可在本地直接运行的中文角色扮演聊天产品原型。它完整演示了用户注册/登录、先选角色再聊天、每 24 小时选择相处方式、服务端会话历史、最近会话续聊、手动新建对话、Token 计量与演示额度，以及独立的运营管理后台。

默认使用隔离的 Mock 回复引擎，不需要任何 Kimi Key，也不会调用外部 AI 服务。

## 快速开始

要求：Node.js 22.13 或更高版本。

```bash
npm ci
npm run dev
```

开发服务启动后：

- 用户端：[http://localhost:3000](http://localhost:3000)
- 独立管理后台：[http://localhost:3000/admin](http://localhost:3000/admin)

如需让同一 Wi-Fi 下的安卓手机连接这台电脑，使用：

```bash
npm run dev:lan
```

本地 D1 数据保存在项目的 `.wrangler/` 目录中，刷新页面或重启开发服务后仍会保留。这个目录已加入 `.gitignore`。

## 两条演示路径

### 用户端

可以自行注册，也可以直接使用种子账号：

- 邮箱：`demo@lingjing.local`
- 密码：`demo1234`

推荐体验顺序：

1. 登录后从 3 位已发布角色中任选一位。
2. 首次进入某位角色时选择今天的相处方式：`听 TA 说说`、`自然互动`或`听我说说`。
3. 发送消息，观察三种模式分别产生较长、标准或精简回复，同时验证额度扣减和消息持久化。
4. 刷新页面或再次进入同一角色，选择仍由服务端保持；24 小时内不能改选，到期后重新选择。
5. 返回角色列表后再次进入同一角色，默认继续最近的会话。
6. 在聊天页右上角点“新对话”，验证手动开启独立会话；当天的相处方式仍适用于这个角色的新会话。
7. 点侧栏“演示充值”，验证余额增加。界面会明确提示没有发生真实支付。

### 管理后台

后台是与用户端分离的独立入口 `/admin`：

- 邮箱：`admin@lingjing.local`
- 密码：`demo1234`

后台可完成：

- 新增角色；
- 编辑名称、头像文字、展示描述、背景、性格、说话习惯、聊天风格、开场白；
- 编辑仅服务端使用的系统提示词；
- 发布或下架角色；
- 立即验证只有已发布角色会出现在用户端；
- 查询并修改客户名称、登录邮箱，安全重置客户密码；
- 查看客户余额、会话量、输入/输出 Token 与累计计费；
- 人工充值或扣减演示额度，并写入可追溯额度流水；
- 查看逐次 API 用量明细、修改演示计费参数；
- 在“API 设置”中切换 Mock / Kimi、填写模型与 Kimi API Key。

后台不能查看任何用户明文密码，只能执行重置；重置后会吊销该客户已有登录会话。最高管理员自身账户使用独立的一次性安全设置流程，不在普通客户列表中修改。

所有种子账号仅用于本地演示，不应沿用到公网生产环境。

公网部署会设置 `APP_ENV=production`，隐藏上述演示账号快捷入口、不创建共享体验用户，并要求由托管平台 Secret 提供独立的 `SEED_ADMIN_PASSWORD`。管理员密码不会进入浏览器、APK 或 Git 仓库。

当前公网试用地址：

- 用户端：<https://lingjing-role-chat.n2zhsh00.chatgpt.site>
- 独立管理后台：<https://lingjing-role-chat.n2zhsh00.chatgpt.site/admin>

安卓 `0.3.0-public-trial` 起会默认连接这个 HTTPS 地址，首次安装即可打开公网客户前端；顶部“服务器”入口仍允许开发者切换到其他环境。

## 安卓试用 App

`android/` 是一个可安装的原生安卓客户端壳（最低 Android 7.0）。它不会在手机里另建角色或聊天数据库，也不包含 Kimi Key；App 直接加载用户填写的网页版服务地址，继续使用网页的同源 API、登录体系和服务端数据库。

因此数据链路是：

```text
安卓 App ──┐
           ├── 同一个网页服务 / API ── 同一个 D1 数据库
网页客户端 ─┤
管理后台 ───┘
```

管理员在网页后台编辑、发布或下架角色后，安卓 App 点击顶部“刷新”或重新进入即可读取最新数据。用户账户、额度、24 小时相处方式、会话和消息记录也都与网页端共享；App 内的 Cookie 只负责保持这台手机的登录状态。

### 本地联机体验

1. 电脑运行 `npm run dev:lan`，并允许系统防火墙放行该开发服务。
2. 查看电脑的局域网 IPv4 地址，例如 `192.168.1.20`；手机和电脑需在同一网络。
3. 手机安装试用 APK，首次启动填写 `http://192.168.1.20:3000`。
4. 电脑继续从 `http://localhost:3000/admin` 登录后台。此时后台与手机虽然访问地址不同，但连接的是同一服务进程和数据库。

试用 APK 为方便局域网开发而允许 HTTP；正式发布时必须配置稳定的 HTTPS 服务域名，并关闭明文 HTTP。当前仓库没有自动部署服务，也没有把任何密钥写进 APK。

### 自行构建

用 Android Studio 打开 `android/`，或在已配置 JDK 17 和 Android SDK 35 的环境中运行：

```powershell
cd android
.\gradlew.bat assembleDebug
```

项目默认预填当前公网试用地址。若希望构建时改用其他服务地址：

```powershell
.\gradlew.bat assembleDebug -PLINGJING_SERVER_URL=https://your-domain.example
```

用户仍可从 App 顶部“服务器”按钮切换地址。对外商用前还需要生成并妥善保管正式签名、关闭调试能力、完成隐私与合规检查，并按应用商店规则生成签名的 AAB/APK；本次交付是可安装的试用 Debug APK。

## 数据与架构

- Cloudflare D1 / SQLite 是用户、会话、消息、角色、余额和额度流水的权威数据源。
- 每条用户消息和角色回复都会写入服务端数据库。
- 每次回复还会写入 `usage_events`，记录引擎、模型、输入 Token、输出 Token、站内演示扣费与执行状态。
- 浏览器 `localStorage` 只保存最近访问角色这一条 UI 提示，不参与账号、余额或聊天历史判断。
- 每位用户对每位角色的当日相处方式保存在 `daily_chat_preferences`，选择后精确生效 24 小时；聊天接口会在服务端再次校验，浏览器不能绕过。
- 登录使用 HttpOnly、SameSite=Lax 会话 Cookie；试用密码使用 PBKDF2-SHA256 哈希保存。
- 角色表从一开始就是多角色结构，后台新增角色无需修改前端代码。
- `db/schema.ts` 是结构定义，`drizzle/` 保存生成的 SQL 迁移；本地开发还会在首次请求时安全地初始化空库并插入种子数据。

主要边界：

```text
浏览器（用户端 / 后台）
        │ 仅同源 JSON 请求；API Key 只可提交、永不回显
        ▼
服务端路由 ─── D1：用户、角色、会话、消息、额度流水
        │
        └── ChatReplyProvider
              ├── MockReplyAdapter（默认，本地可运行）
              └── KimiReplyAdapter（生产接入缝）
```

## 从管理后台切换到 Kimi

登录 `/admin` 后打开“API 设置”，选择 Kimi、填写模型名称和 API Key，再保存即可。配置会立即供网页版和安卓 App 共用，无需重新打包 APK。

API Key 在服务端用 AES-GCM 加密后才写入 D1；解密主密钥 `CONFIG_ENCRYPTION_KEY` 只能作为托管平台 Secret 存在。后台 GET 接口只返回“是否已配置”，不会返回密钥、密文或解密主密钥。适配器位于 `lib/chat-provider.ts`，浏览器也不会收到角色系统提示词。

为了限制服务端请求伪造风险，当前试用版只允许 Kimi 官方 HTTPS 基础地址 `https://api.moonshot.cn/v1`。模型名称可以在后台调整。

本地开发也保留环境变量回退缝。复制配置模板：

```powershell
Copy-Item .dev.vars.example .dev.vars
```

然后只在未提交的 `.dev.vars` 中设置：

```dotenv
CHAT_PROVIDER=kimi
KIMI_API_KEY=your_server_side_key
KIMI_BASE_URL=https://api.moonshot.cn/v1
KIMI_MODEL=kimi-k2.6
CONFIG_ENCRYPTION_KEY=your_random_32_byte_base64url_key
```

若要在本地通过后台保存 Key，可用 `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"` 生成仅供本机 `.dev.vars` 使用的加密主密钥；不要提交该值。

在新的本地数据库中重启开发服务即可；数据库已经存在时，以后台保存的配置为准。Kimi 开放平台当前提供兼容 OpenAI Chat Completions 的接口，服务端适配器按其官方 `/v1/chat/completions` 方式调用；上线前请再次核对[官方 API 概述](https://platform.kimi.com/docs/api/overview)和[创建对话补全文档](https://platform.kimi.com/docs/api/chat)。

生产环境中应通过托管平台的 Secret 管理配置 `KIMI_API_KEY`，禁止使用 `NEXT_PUBLIC_` 前缀、禁止提交到 Git、禁止由浏览器直接调用 Kimi。

## 额度与支付说明

当前客户侧“充值”和后台人工充值都只调整站内演示额度并写入 `credit_ledger`；没有接入微信支付、支付宝，也不会创建真实订单或扣款。后台计费规则按输入/输出 Token 计算站内点数，Mock 引擎使用近似 Token，Kimi 引擎优先采用 API 返回的真实用量。这不是 Kimi 平台账单或人民币金额。

正式支付至少需要：

1. 完成微信支付 / 支付宝商户进件与应用配置；
2. 服务端创建订单并保存不可重复的商户订单号；
3. 对支付平台异步通知做签名验证、金额与商户校验；
4. 以幂等事务更新订单和额度流水，绝不相信浏览器传来的“支付成功”；
5. 增加退款、对账、异常重试和审计记录。

现有 `credit_ledger` 与 `/api/wallet` 路由是这一流程的演示边界，不是可直接上线的支付实现。

## 生产化仍需完成

- 将演示账号替换为正式身份系统，补充邮箱验证、找回密码、CSRF 防护、登录限流和会话吊销。
- 为聊天接口增加限流、内容安全策略、超时/重试、流式输出与更完整的上下文裁剪。
- 将数据库运行时自初始化改为受控迁移发布流程，并建立备份、删除与数据导出机制。
- 对管理员权限增加组织级授权、操作审计和更细粒度角色。
- 完成隐私政策、用户协议、未成年人保护与角色内容治理。
- 完成支付商户接入和服务端签名回调验证。

## 验证

```bash
npm run build
npm test
```

`npm test` 会重新构建，并检查用户端入口、独立后台入口、产品元数据、安卓客户端共享服务地址，以及 Mock/Kimi 适配器的服务端隔离约束。
