"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { AppUser, CharacterAdmin } from "../../lib/types";
import { AdminApiPanel, AdminUsagePanel, AdminUsersPanel } from "./AdminPanels";

type AdminPayload = { user: AppUser; characters: CharacterAdmin[] };
type AdminState = "loading" | "signed-out" | "forbidden" | "ready";
type AdminSection = "roles" | "users" | "usage" | "api";

const sectionTitles: Record<AdminSection, { kicker: string; title: string }> = {
  roles: { kicker: "内容工作台", title: "角色管理" },
  users: { kicker: "客户运营", title: "用户与账户" },
  usage: { kicker: "计量中心", title: "用量与计费" },
  api: { kicker: "服务配置", title: "API 设置" },
};

const blankCharacter: CharacterAdmin = {
  id: "",
  name: "",
  avatar: "新",
  accent: "violet",
  tagline: "",
  presentation: "",
  background: "",
  personality: "",
  speechHabits: "",
  chatStyle: "",
  systemPrompt: "",
  greeting: "",
  isPublished: false,
  updatedAt: "",
};

async function json<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...options, headers: { "content-type": "application/json", ...(options?.headers ?? {}) } });
  const payload = await response.json() as T & { error?: string };
  if (!response.ok) {
    const error = new Error(payload.error || "请求失败") as Error & { status: number };
    error.status = response.status;
    throw error;
  }
  return payload;
}

export default function AdminApp() {
  const [state, setState] = useState<AdminState>("loading");
  const [payload, setPayload] = useState<AdminPayload | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [form, setForm] = useState<CharacterAdmin>(blankCharacter);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [loginError, setLoginError] = useState("");
  const [demoAccountsEnabled, setDemoAccountsEnabled] = useState(false);
  const [section, setSection] = useState<AdminSection>("roles");

  async function loadAdmin(selectId?: string) {
    try {
      const next = await json<AdminPayload>("/api/admin/characters");
      setPayload(next);
      setState("ready");
      const targetId = selectId || selectedId || next.characters[0]?.id || "";
      setSelectedId(targetId);
      setForm(next.characters.find((character) => character.id === targetId) ?? blankCharacter);
    } catch (error) {
      const status = (error as Error & { status?: number }).status;
      setState(status === 403 ? "forbidden" : "signed-out");
    }
  }

  useEffect(() => {
    let cancelled = false;
    json<{ demoAccountsEnabled: boolean }>("/api/bootstrap").then((bootstrap) => {
      if (!cancelled) setDemoAccountsEnabled(bootstrap.demoAccountsEnabled);
    }).catch(() => {});
    json<AdminPayload>("/api/admin/characters").then((next) => {
      if (cancelled) return;
      setPayload(next);
      setState("ready");
      const targetId = next.characters[0]?.id || "";
      setSelectedId(targetId);
      setForm(next.characters[0] ?? blankCharacter);
    }).catch((error) => {
      if (cancelled) return;
      setState((error as Error & { status?: number }).status === 403 ? "forbidden" : "signed-out");
    });
    return () => { cancelled = true; };
  }, []);

  const stats = useMemo(() => ({
    total: payload?.characters.length ?? 0,
    published: payload?.characters.filter((character) => character.isPublished).length ?? 0,
    draft: payload?.characters.filter((character) => !character.isPublished).length ?? 0,
  }), [payload]);

  function selectCharacter(character: CharacterAdmin) {
    setSelectedId(character.id);
    setForm(character);
    setMessage("");
  }

  function update<K extends keyof CharacterAdmin>(key: K, value: CharacterAdmin[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setLoginError("");
    try {
      await json("/api/auth", { method: "POST", body: JSON.stringify({ action: "login", email: fields.get("email"), password: fields.get("password") }) });
      await loadAdmin();
    } catch (error) { setLoginError(error instanceof Error ? error.message : "登录失败"); }
  }

  async function logout() {
    await json("/api/auth", { method: "POST", body: JSON.stringify({ action: "logout" }) });
    setState("signed-out");
    setPayload(null);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      const result = await json<{ characters: CharacterAdmin[]; savedId: string }>("/api/admin/characters", { method: "POST", body: JSON.stringify(form) });
      const nextPayload = payload ? { ...payload, characters: result.characters } : null;
      setPayload(nextPayload);
      setSelectedId(result.savedId);
      setForm(result.characters.find((character) => character.id === result.savedId) ?? form);
      setMessage("已保存，用户端角色列表会立即按发布状态更新。 ");
    } catch (error) { setMessage(error instanceof Error ? error.message : "保存失败"); }
    finally { setSaving(false); }
  }

  if (state === "loading") return <div className="admin-loading"><div className="brand-seal dark">境</div><p>正在进入管理后台…</p></div>;
  if (state === "signed-out") return (
    <main className="admin-login-page"><section className="admin-login-brand"><Link href="/" className="admin-wordmark">灵境 <small>ADMIN CONSOLE</small></Link><div><span>独立管理入口</span><h1>让每个角色<br />都有清晰的灵魂。</h1><p>管理角色设定、提示词与发布状态。此入口与用户端体验明确分离。</p></div><Link className="back-customer" href="/">← 返回用户端</Link></section><section className="admin-login-panel"><form onSubmit={login}><span className="admin-kicker">ADMIN ACCESS</span><h2>登录管理后台</h2><p>{demoAccountsEnabled ? "试用版使用本地演示管理员账号。" : "请输入你创建的最高管理员账户。"}</p><label>管理员邮箱<input name="email" type="email" defaultValue={demoAccountsEnabled ? "admin@lingjing.local" : ""} placeholder="你创建的管理员邮箱" /></label><label>密码<input name="password" type="password" defaultValue={demoAccountsEnabled ? "demo1234" : ""} /></label>{loginError && <div className="admin-error">{loginError}</div>}<button className="admin-primary">进入后台 →</button>{demoAccountsEnabled && <div className="admin-demo-credential"><b>演示账号</b><span>admin@lingjing.local</span><span>demo1234</span></div>}</form></section></main>
  );
  if (state === "forbidden") return <main className="forbidden-page"><div className="brand-seal dark">!</div><h1>当前账号没有后台权限</h1><p>请退出用户账号，再使用管理员账号登录。</p><button onClick={logout}>退出并切换账号</button><Link href="/">返回用户端</Link></main>;

  return (
    <main className="admin-shell">
      <aside className="admin-sidebar">
        <Link href="/admin" className="admin-wordmark">灵境 <small>ADMIN CONSOLE</small></Link>
        <nav><button className={section === "roles" ? "active" : ""} onClick={() => setSection("roles")}><span>◫</span>角色管理</button><button className={section === "users" ? "active" : ""} onClick={() => setSection("users")}><span>◎</span>用户与账户</button><button className={section === "usage" ? "active" : ""} onClick={() => setSection("usage")}><span>⌁</span>用量与计费</button><button className={section === "api" ? "active" : ""} onClick={() => setSection("api")}><span>⚙</span>API 设置</button></nav>
        <div className="admin-side-bottom"><div className="admin-user"><span>{payload?.user.name.slice(0, 1)}</span><div><b>{payload?.user.name}</b><small>超级管理员 · 演示</small></div></div><Link href="/">↗ 打开用户端</Link><button onClick={logout}>退出登录</button></div>
      </aside>
      <section className="admin-main">
        <div className="admin-mobile-nav"><button className={section === "roles" ? "active" : ""} onClick={() => setSection("roles")}>角色</button><button className={section === "users" ? "active" : ""} onClick={() => setSection("users")}>用户</button><button className={section === "usage" ? "active" : ""} onClick={() => setSection("usage")}>用量</button><button className={section === "api" ? "active" : ""} onClick={() => setSection("api")}>API</button></div>
        <header className="admin-topbar"><div><span>{sectionTitles[section].kicker}</span><h1>{sectionTitles[section].title}</h1></div>{section === "roles" && <button onClick={() => { setSelectedId(""); setForm(blankCharacter); setMessage(""); }}>＋ 新建角色</button>}</header>
        {section === "roles" ? <>
        <div className="admin-stats"><article><span>全部角色</span><b>{String(stats.total).padStart(2, "0")}</b><small>个角色档案</small></article><article><span>已发布</span><b>{String(stats.published).padStart(2, "0")}</b><small><i className="green-dot" /> 用户端可见</small></article><article><span>草稿 / 下架</span><b>{String(stats.draft).padStart(2, "0")}</b><small>仅后台可见</small></article><article className="provider-stat"><span>回复引擎</span><b>可配置</b><small>前往 API 设置切换</small></article></div>
        <div className="admin-workspace">
          <section className="role-list-panel"><div className="panel-heading"><div><h2>角色档案</h2><span>{stats.total} 个</span></div><button title="新建角色" onClick={() => { setSelectedId(""); setForm(blankCharacter); }}>＋</button></div><div className="admin-role-list">{payload?.characters.map((character) => <button className={selectedId === character.id ? "selected" : ""} key={character.id} onClick={() => selectCharacter(character)}><span className={`admin-role-avatar accent-${character.accent}`}>{character.avatar}</span><div><b>{character.name}</b><small>{character.tagline}</small><em className={character.isPublished ? "published" : "draft"}>{character.isPublished ? "● 已发布" : "○ 未发布"}</em></div><i>›</i></button>)}</div></section>
          <form className="role-editor" onSubmit={save}><div className="editor-heading"><div><span>{form.id ? "编辑角色" : "新建角色"}</span><h2>{form.name || "未命名角色"}</h2></div><label className="publish-switch"><input type="checkbox" checked={form.isPublished} onChange={(event) => update("isPublished", event.target.checked)} /><i /><span>{form.isPublished ? "已发布" : "未发布"}</span></label></div>{message && <div className="admin-message">{message}</div>}
            <div className="editor-section"><h3><span>01</span>基础展示</h3><div className="form-grid compact"><label>角色名称<input value={form.name} onChange={(event) => update("name", event.target.value)} placeholder="例如：沈砚" required /></label><label>头像文字<input value={form.avatar} onChange={(event) => update("avatar", event.target.value.slice(0, 2))} placeholder="1—2 个字" /></label><label>视觉色调<select value={form.accent} onChange={(event) => update("accent", event.target.value)}><option value="slate">墨青</option><option value="crimson">绛红</option><option value="teal">松石</option><option value="violet">雾紫</option><option value="amber">琥珀</option></select></label><label className="wide-field">一句话定位<input value={form.tagline} onChange={(event) => update("tagline", event.target.value)} placeholder="让用户快速理解角色" required /></label><label className="wide-field">外观 / 呈现<textarea value={form.presentation} onChange={(event) => update("presentation", event.target.value)} placeholder="外貌、服装、空间氛围等" rows={2} /></label></div></div>
            <div className="editor-section"><h3><span>02</span>角色内核</h3><div className="form-grid"><label>背景设定<textarea value={form.background} onChange={(event) => update("background", event.target.value)} rows={4} required /></label><label>性格关键词与边界<textarea value={form.personality} onChange={(event) => update("personality", event.target.value)} rows={4} required /></label><label>说话习惯<textarea value={form.speechHabits} onChange={(event) => update("speechHabits", event.target.value)} rows={3} /></label><label>聊天风格<textarea value={form.chatStyle} onChange={(event) => update("chatStyle", event.target.value)} rows={3} /></label></div></div>
            <div className="editor-section prompt-section"><h3><span>03</span>对话配置 <em>仅服务端使用</em></h3><label>系统提示词<textarea className="prompt-input" value={form.systemPrompt} onChange={(event) => update("systemPrompt", event.target.value)} rows={6} placeholder="定义角色身份、语气、边界与回复原则……" required /><small>此字段不会发送到浏览器用户端；调用 Kimi 时仅由服务端组装。</small></label><label>首次见面开场白<textarea value={form.greeting} onChange={(event) => update("greeting", event.target.value)} rows={4} placeholder="用户新建会话时看到的第一句话" required /></label></div>
            <footer className="editor-footer"><span>最后更新：{form.updatedAt ? new Date(form.updatedAt.replace(" ", "T") + "Z").toLocaleString("zh-CN") : "尚未保存"}</span><div><button type="button" className="ghost-button" onClick={() => setForm(payload?.characters.find((character) => character.id === selectedId) ?? blankCharacter)}>撤销修改</button><button className="admin-primary" disabled={saving}>{saving ? "保存中…" : "保存角色"}</button></div></footer>
          </form>
        </div>
        </> : section === "users" ? <AdminUsersPanel /> : section === "usage" ? <AdminUsagePanel /> : <AdminApiPanel />}
      </section>
    </main>
  );
}
