# 灵境 · 角色对话试用版

一个可在本地直接运行的中文角色扮演聊天产品原型。它完整演示了用户注册/登录、先选角色再聊天、服务端会话历史、最近会话续聊、手动新建对话、额度消耗与演示充值，以及独立的角色管理后台。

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

本地 D1 数据保存在项目的 `.wrangler/` 目录中，刷新页面或重启开发服务后仍会保留。这个目录已加入 `.gitignore`。

## 两条演示路径

### 用户端

可以自行注册，也可以直接使用种子账号：

- 邮箱：`demo@lingjing.local`
- 密码：`demo1234`

推荐体验顺序：

1. 登录后从 3 位已发布角色中任选一位。
2. 发送消息，观察 Mock 引擎按角色口吻回复、额度扣减和消息持久化。
3. 返回角色列表后再次进入同一角色，默认继续最近的会话。
4. 在聊天页右上角点“新对话”，验证手动开启独立会话。
5. 点侧栏“演示充值”，验证余额增加。界面会明确提示没有发生真实支付。

### 管理后台

后台是与用户端分离的独立入口 `/admin`：

- 邮箱：`admin@lingjing.local`
- 密码：`demo1234`

后台可完成：

- 新增角色；
- 编辑名称、头像文字、展示描述、背景、性格、说话习惯、聊天风格、开场白；
- 编辑仅服务端使用的系统提示词；
- 发布或下架角色；
- 立即验证只有已发布角色会出现在用户端。

所有种子账号仅用于本地演示，不应沿用到公网生产环境。

## 数据与架构

- Cloudflare D1 / SQLite 是用户、会话、消息、角色、余额和额度流水的权威数据源。
- 每条用户消息和角色回复都会写入服务端数据库。
- 浏览器 `localStorage` 只保存最近访问角色这一条 UI 提示，不参与账号、余额或聊天历史判断。
- 登录使用 HttpOnly、SameSite=Lax 会话 Cookie；试用密码使用 PBKDF2-SHA256 哈希保存。
- 角色表从一开始就是多角色结构，后台新增角色无需修改前端代码。
- `db/schema.ts` 是结构定义，`drizzle/` 保存生成的 SQL 迁移；本地开发还会在首次请求时安全地初始化空库并插入种子数据。

主要边界：

```text
浏览器（用户端 / 后台）
        │ 仅同源 JSON 请求；无 API Key
        ▼
服务端路由 ─── D1：用户、角色、会话、消息、额度流水
        │
        └── ChatReplyProvider
              ├── MockReplyAdapter（默认，本地可运行）
              └── KimiReplyAdapter（生产接入缝）
```

## 切换到 Kimi（服务端配置）

适配器位于 `lib/chat-provider.ts`。浏览器代码不知道 API Key，也不会收到系统提示词。

本地联调时复制配置模板：

```powershell
Copy-Item .dev.vars.example .dev.vars
```

然后只在未提交的 `.dev.vars` 中设置：

```dotenv
CHAT_PROVIDER=kimi
KIMI_API_KEY=your_server_side_key
KIMI_BASE_URL=https://api.moonshot.cn/v1
KIMI_MODEL=kimi-k2.6
```

重启开发服务即可。Kimi 开放平台当前提供兼容 OpenAI Chat Completions 的接口，服务端适配器按其官方 `/v1/chat/completions` 方式调用；上线前请再次核对[官方 API 概述](https://platform.kimi.com/docs/api/overview)和[创建对话补全文档](https://platform.kimi.com/docs/api/chat)。

生产环境中应通过托管平台的 Secret 管理配置 `KIMI_API_KEY`，禁止使用 `NEXT_PUBLIC_` 前缀、禁止提交到 Git、禁止由浏览器直接调用 Kimi。

## 额度与支付说明

当前“充值”只调用本地 `/api/wallet` 模拟增加额度，并写入 `credit_ledger`；没有接入微信支付、支付宝，也不会创建真实订单或扣款。

正式支付至少需要：

1. 完成微信支付 / 支付宝商户进件与应用配置；
2. 服务端创建订单并保存不可重复的商户订单号；
3. 对支付平台异步通知做签名验证、金额与商户校验；
4. 以幂等事务更新订单和额度流水，绝不相信浏览器传来的“支付成功”；
5. 增加退款、对账、异常重试和审计记录。

现有 `credit_ledger` 与 `/api/wallet` 路由是这一流程的演示边界，不是可直接上线的支付实现。

## 生产化仍需完成

- 将演示账号替换为正式身份系统，补充邮箱验证、找回密码、CSRF 防护、登录限流和会话吊销。
- 为聊天接口增加限流、内容安全策略、超时/重试、流式输出、上下文裁剪与真实 token 计量。
- 将数据库运行时自初始化改为受控迁移发布流程，并建立备份、删除与数据导出机制。
- 对管理员权限增加组织级授权、操作审计和更细粒度角色。
- 完成隐私政策、用户协议、未成年人保护与角色内容治理。
- 完成支付商户接入和服务端签名回调验证。

## 验证

```bash
npm run build
npm test
```

`npm test` 会重新构建，并检查用户端入口、独立后台入口、产品元数据，以及 Mock/Kimi 适配器的服务端隔离约束。
