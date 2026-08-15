"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";

async function api<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...options, headers: { "content-type": "application/json", ...(options?.headers ?? {}) } });
  const payload = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(payload.error || "请求失败");
  return payload;
}

type ManagedUser = {
  id: string;
  email: string;
  name: string;
  role: "user" | "admin";
  credits: number;
  createdAt: string;
  conversationCount: number;
  inputTokens: number;
  outputTokens: number;
  creditsBilled: number;
};

export function AdminUsersPanel() {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("正在读取用户…");
  const [saving, setSaving] = useState(false);
  const selected = users.find((user) => user.id === selectedId) ?? users.find((user) => user.role === "user");
  const visible = useMemo(() => users.filter((user) => `${user.name}${user.email}`.toLowerCase().includes(query.toLowerCase())), [users, query]);

  useEffect(() => { api<{ users: ManagedUser[] }>("/api/admin/users").then((result) => {
    setUsers(result.users);
    setSelectedId(result.users.find((user) => user.role === "user")?.id || "");
    setMessage("");
  }).catch((error) => setMessage(error instanceof Error ? error.message : "读取失败")); }, []);

  async function submit(action: string, body: Record<string, unknown>) {
    if (!selected) return;
    setSaving(true);
    try {
      const result = await api<{ users: ManagedUser[]; message: string }>("/api/admin/users", {
        method: "POST", body: JSON.stringify({ action, userId: selected.id, ...body }),
      });
      setUsers(result.users);
      setMessage(result.message);
    } catch (error) { setMessage(error instanceof Error ? error.message : "保存失败"); }
    finally { setSaving(false); }
  }

  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void submit("profile", { name: fields.get("name"), email: fields.get("email") });
  }

  function resetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    void submit("password", { password: fields.get("password") }).then(() => form.reset());
  }

  function adjustCredit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    void submit("credit", { delta: Number(fields.get("delta")), note: fields.get("note") }).then(() => form.reset());
  }

  return <div className="ops-layout">
    <section className="ops-list-panel">
      <div className="ops-panel-head"><div><span>ACCOUNT DIRECTORY</span><h2>用户账户</h2></div><b>{users.filter((user) => user.role === "user").length}</b></div>
      <label className="ops-search">搜索用户<input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="姓名或邮箱" /></label>
      <div className="ops-user-list">{visible.map((user) => <button key={user.id} disabled={user.role === "admin"} className={selected?.id === user.id ? "selected" : ""} onClick={() => setSelectedId(user.id)}><span>{user.name.slice(0, 1)}</span><div><b>{user.name}</b><small>{user.email}</small></div><em>{user.role === "admin" ? "最高管理员" : `${user.credits.toLocaleString()} 点`}</em></button>)}</div>
    </section>
    <section className="ops-detail-panel">
      {!selected ? <div className="ops-empty">暂无可管理的客户账户</div> : <>
        <header className="ops-detail-head"><div><span>USER PROFILE</span><h2>{selected.name}</h2><p>{selected.email}</p></div><div className="balance-display"><small>当前余额</small><b>{selected.credits.toLocaleString()}</b><span>演示额度</span></div></header>
        {message && <div className="admin-message">{message}</div>}
        <div className="user-metrics"><article><span>会话数</span><b>{selected.conversationCount}</b></article><article><span>输入 Token</span><b>{selected.inputTokens.toLocaleString()}</b></article><article><span>输出 Token</span><b>{selected.outputTokens.toLocaleString()}</b></article><article><span>累计计费</span><b>{selected.creditsBilled.toLocaleString()}</b></article></div>
        <div className="ops-form-grid">
          <form onSubmit={saveProfile}><h3>账户资料</h3><p>修改后立即用于网页版与安卓 App 登录。</p><label>用户名称<input name="name" defaultValue={selected.name} key={`${selected.id}-name`} required /></label><label>登录邮箱<input name="email" type="email" defaultValue={selected.email} key={`${selected.id}-email`} required /></label><button disabled={saving}>保存资料</button></form>
          <form onSubmit={adjustCredit}><h3>人工充值 / 扣减</h3><p>正数充值、负数扣减；每笔操作写入服务端额度流水。</p><label>变动额度<input name="delta" type="number" step="1" placeholder="例如 500 或 -100" required /></label><label>操作备注<input name="note" placeholder="例如：客服补偿" required /></label><button disabled={saving}>确认调整余额</button></form>
          <form onSubmit={resetPassword} className="danger-form"><h3>重置登录密码</h3><p>后台无法查看任何明文密码。重置后，该用户所有已登录设备会立即退出。</p><label>新密码<input name="password" type="password" minLength={12} autoComplete="new-password" placeholder="至少 12 位" required /></label><button disabled={saving}>重置密码并退出设备</button></form>
        </div>
      </>}
    </section>
  </div>;
}

type UsagePayload = {
  totals: { calls: number; inputTokens: number; outputTokens: number; creditsBilled: number };
  perUser: Array<{ userId: string; name: string; email: string; credits: number; calls: number; inputTokens: number; outputTokens: number; creditsBilled: number }>;
  recentEvents: Array<{ id: string; provider: string; model: string; inputTokens: number; outputTokens: number; creditsCharged: number; status: string; createdAt: string; userName: string; userEmail: string }>;
  billing: { inputCreditsPer1k: number; outputCreditsPer1k: number; minimumCharge: number };
};

export function AdminUsagePanel() {
  const [data, setData] = useState<UsagePayload | null>(null);
  const [message, setMessage] = useState("正在汇总用量…");

  useEffect(() => { api<UsagePayload>("/api/admin/usage").then((result) => {
    setData(result); setMessage("");
  }).catch((error) => setMessage(error instanceof Error ? error.message : "读取失败")); }, []);

  async function saveBilling(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    try {
      const result = await api<{ billing: UsagePayload["billing"]; message: string }>("/api/admin/usage", { method: "POST", body: JSON.stringify({ inputCreditsPer1k: Number(fields.get("input")), outputCreditsPer1k: Number(fields.get("output")), minimumCharge: Number(fields.get("minimum")) }) });
      setData((current) => current ? { ...current, billing: result.billing } : current);
      setMessage(result.message);
    } catch (error) { setMessage(error instanceof Error ? error.message : "保存失败"); }
  }

  const totals = data?.totals ?? { calls: 0, inputTokens: 0, outputTokens: 0, creditsBilled: 0 };
  return <div className="usage-dashboard">
    {message && <div className="admin-message standalone">{message}</div>}
    <div className="usage-cards"><article><span>API 调用次数</span><b>{totals.calls.toLocaleString()}</b><small>每次角色回复计一笔</small></article><article><span>输入 Token</span><b>{totals.inputTokens.toLocaleString()}</b><small>已发送给引擎的上下文</small></article><article><span>输出 Token</span><b>{totals.outputTokens.toLocaleString()}</b><small>角色回复实际用量</small></article><article><span>累计计费</span><b>{totals.creditsBilled.toLocaleString()}</b><small>演示额度，非人民币</small></article></div>
    <div className="usage-grid">
      <section className="ops-table-card"><header><div><span>BY CUSTOMER</span><h2>客户用量排行</h2></div></header><div className="ops-table-wrap"><table><thead><tr><th>客户</th><th>调用</th><th>输入</th><th>输出</th><th>计费</th><th>余额</th></tr></thead><tbody>{data?.perUser.map((row) => <tr key={row.userId}><td><b>{row.name}</b><small>{row.email}</small></td><td>{row.calls}</td><td>{row.inputTokens.toLocaleString()}</td><td>{row.outputTokens.toLocaleString()}</td><td>{row.creditsBilled.toLocaleString()}</td><td>{row.credits.toLocaleString()}</td></tr>)}</tbody></table></div></section>
      <form className="billing-card" onSubmit={saveBilling}><span>DEMO BILLING</span><h2>演示计费规则</h2><p>按模型返回的 Token 计量；Mock 使用近似值。此处仅管理站内演示额度，不代表 Kimi 实际账单。</p><label>输入每 1,000 Token<input name="input" type="number" min="0" defaultValue={data?.billing.inputCreditsPer1k ?? 6} key={`i-${data?.billing.inputCreditsPer1k}`} /></label><label>输出每 1,000 Token<input name="output" type="number" min="0" defaultValue={data?.billing.outputCreditsPer1k ?? 18} key={`o-${data?.billing.outputCreditsPer1k}`} /></label><label>单次最低扣费<input name="minimum" type="number" min="0" defaultValue={data?.billing.minimumCharge ?? 1} key={`m-${data?.billing.minimumCharge}`} /></label><button>保存计费规则</button></form>
    </div>
    <section className="ops-table-card recent-usage"><header><div><span>RECENT EVENTS</span><h2>最近 Token 明细</h2></div><small>最多显示 100 条</small></header><div className="ops-table-wrap"><table><thead><tr><th>时间 / 用户</th><th>引擎 / 模型</th><th>输入</th><th>输出</th><th>扣费</th><th>状态</th></tr></thead><tbody>{data?.recentEvents.map((event) => <tr key={event.id}><td><b>{new Date(event.createdAt.replace(" ", "T") + "Z").toLocaleString("zh-CN")}</b><small>{event.userName} · {event.userEmail}</small></td><td><b>{event.provider.toUpperCase()}</b><small>{event.model}</small></td><td>{event.inputTokens.toLocaleString()}</td><td>{event.outputTokens.toLocaleString()}</td><td>{event.creditsCharged.toLocaleString()}</td><td><em className={event.status === "completed" ? "ok" : "warn"}>{event.status === "completed" ? "已完成" : "余额不足"}</em></td></tr>)}</tbody></table></div></section>
  </div>;
}

type ProviderSettings = { provider: "mock" | "kimi"; baseUrl: string; model: string; hasApiKey: boolean; updatedAt: string | null };

export function AdminApiPanel() {
  const [settings, setSettings] = useState<ProviderSettings | null>(null);
  const [provider, setProvider] = useState<"mock" | "kimi">("mock");
  const [message, setMessage] = useState("正在读取服务端配置…");
  const [saving, setSaving] = useState(false);

  useEffect(() => { api<ProviderSettings>("/api/admin/provider-settings").then((result) => { setSettings(result); setProvider(result.provider); setMessage(""); }).catch((error) => setMessage(error instanceof Error ? error.message : "读取失败")); }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setSaving(true);
    try {
      const result = await api<ProviderSettings & { message: string }>("/api/admin/provider-settings", { method: "POST", body: JSON.stringify({ provider, baseUrl: fields.get("baseUrl"), model: fields.get("model"), apiKey: fields.get("apiKey") }) });
      setSettings(result); setMessage(result.message);
      const keyInput = form.elements.namedItem("apiKey") as HTMLInputElement | null;
      if (keyInput) keyInput.value = "";
    } catch (error) { setMessage(error instanceof Error ? error.message : "保存失败"); }
    finally { setSaving(false); }
  }

  return <div className="api-settings-layout">
    <section className="api-settings-card"><header><span>SERVER-SIDE AI</span><h2>回复引擎设置</h2><p>这里保存的配置同时供网页版与安卓 App 使用；客户端不会接触 API Key。</p></header>{message && <div className="admin-message">{message}</div>}<form onSubmit={save}>
      <div className="provider-choice"><button type="button" className={provider === "mock" ? "selected" : ""} onClick={() => setProvider("mock")}><span>MOCK</span><b>本地演示引擎</b><small>无需密钥，适合界面测试</small></button><button type="button" className={provider === "kimi" ? "selected" : ""} onClick={() => setProvider("kimi")}><span>KIMI</span><b>Kimi API</b><small>真实上下文与模型回复</small></button></div>
      <label>API 基础地址<input name="baseUrl" defaultValue={settings?.baseUrl ?? "https://api.moonshot.cn/v1"} key={settings?.baseUrl} readOnly /><small>安全起见，当前试用版固定使用 Kimi 官方 HTTPS 地址。</small></label>
      <label>模型名称<input name="model" defaultValue={settings?.model ?? "kimi-k2.6"} key={settings?.model} required /></label>
      <label>Kimi API Key <em className={settings?.hasApiKey ? "configured" : "missing"}>{settings?.hasApiKey ? "● 已安全配置" : "○ 尚未配置"}</em><input name="apiKey" type="password" autoComplete="off" placeholder={settings?.hasApiKey ? "留空即保留现有密钥" : "粘贴你的 Kimi API Key"} /><small>密钥经 AES-GCM 加密后写入服务端数据库；保存后不可查看，只能替换。</small></label>
      <button className="admin-primary" disabled={saving}>{saving ? "加密保存中…" : `保存并${provider === "kimi" ? "启用 Kimi" : "启用 Mock"}`}</button>
    </form></section>
    <aside className="api-security-card"><span>SECURITY BOUNDARY</span><h3>一份配置，两个客户端</h3><div className="api-flow"><b>网页版客户前端</b><b>安卓 App</b><i>↓</i><strong>灵境服务端</strong><i>↓</i><em>Kimi API</em></div><ul><li>管理后台只提交，不回显密钥</li><li>角色提示词仅在服务端组装</li><li>Token 用量写入逐次计费明细</li><li>更改后网页与 App 同时生效</li></ul></aside>
  </div>;
}
