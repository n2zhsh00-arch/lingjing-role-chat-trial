"use client";

import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { AppUser, CharacterPublic, ChatMessage, ConversationSummary, DailyChatMode, InteractionMode } from "../../lib/types";

type Bootstrap = {
  user: AppUser | null;
  characters: CharacterPublic[];
  conversations: ConversationSummary[];
  chatModes: DailyChatMode[];
  provider: string;
  demoMode: boolean;
  demoAccountsEnabled: boolean;
};

type ModePickerRequest = { characterId: string; newChat?: boolean; conversationId?: string };

const modeOptions: Array<{
  id: InteractionMode;
  eyebrow: string;
  title: string;
  description: string;
  length: string;
  bars: number;
}> = [
  { id: "character_leads", eyebrow: "TA 多说一点", title: "听 TA 说说", description: "角色更主动分享见闻和心情，你可以安静听，也可以简单回应。", length: "较长回复", bars: 3 },
  { id: "balanced", eyebrow: "默认 · 有来有回", title: "自然互动", description: "默认节奏。打趣、回应和追问更均衡，适合轻松聊几句。", length: "标准回复", bars: 2 },
  { id: "user_leads", eyebrow: "我多说一点", title: "听我说说", description: "角色少说、认真听，适合倾诉今天的糟心事或分享开心。", length: "精简回复", bars: 1 },
];

function modeExpiryLabel(value: string) {
  const expires = new Date(value);
  return `${expires.toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" })} ${expires.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })} 后可重选`;
}

type ConversationPayload = {
  conversation: { id: string; characterId: string; title: string; updatedAt: string };
  character: CharacterPublic;
  messages: ChatMessage[];
};

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...options, headers: { "content-type": "application/json", ...(options?.headers ?? {}) } });
  const payload = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(payload.error || "请求没有成功");
  return payload;
}

function timeLabel(value: string) {
  const date = new Date(value.replace(" ", "T") + (value.includes("Z") || value.includes("+") ? "" : "Z"));
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return date.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
  return date.toLocaleDateString("zh-CN", { month: "short", day: "numeric" });
}

export default function CustomerApp() {
  const [data, setData] = useState<Bootstrap | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");
  const [screen, setScreen] = useState<"explore" | "chat">("explore");
  const [active, setActive] = useState<ConversationPayload | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");
  const [topupOpen, setTopupOpen] = useState(false);
  const [modePicker, setModePicker] = useState<ModePickerRequest | null>(null);
  const [modeSaving, setModeSaving] = useState(false);
  const [lastCharacterId, setLastCharacterId] = useState(() => {
    if (typeof window === "undefined") return "";
    try { return JSON.parse(localStorage.getItem("lingjing:recent-ui") ?? "{}").lastCharacterId ?? ""; }
    catch { return ""; }
  });
  const messageEnd = useRef<HTMLDivElement>(null);

  async function refresh() {
    const bootstrap = await requestJson<Bootstrap>("/api/bootstrap");
    setData(bootstrap);
    return bootstrap;
  }

  useEffect(() => {
    let cancelled = false;
    requestJson<Bootstrap>("/api/bootstrap").then((bootstrap) => {
      if (!cancelled) setData(bootstrap);
    }).catch((error) => {
      if (!cancelled) setNotice(error.message);
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    messageEnd.current?.scrollIntoView({ behavior: "smooth" });
  }, [active?.messages.length, sending]);

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setAuthBusy(true);
    setAuthError("");
    try {
      await requestJson<{ user: AppUser }>("/api/auth", {
        method: "POST",
        body: JSON.stringify({ action: authMode, name: form.get("name"), email: form.get("email"), password: form.get("password") }),
      });
      await refresh();
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "登录失败");
    } finally {
      setAuthBusy(false);
    }
  }

  async function quickLogin(email: string, admin = false) {
    setAuthBusy(true);
    setAuthError("");
    try {
      await requestJson("/api/auth", { method: "POST", body: JSON.stringify({ action: "login", email, password: "demo1234" }) });
      if (admin) window.location.href = "/admin";
      else await refresh();
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "登录失败");
    } finally { setAuthBusy(false); }
  }

  async function logout() {
    await requestJson("/api/auth", { method: "POST", body: JSON.stringify({ action: "logout" }) });
    setActive(null);
    setScreen("explore");
    await refresh();
  }

  async function openCharacterNow(characterId: string, newChat = false) {
    setOpening(characterId);
    setNotice("");
    try {
      const payload = await requestJson<ConversationPayload>("/api/conversations", {
        method: "POST",
        body: JSON.stringify({ characterId, newChat }),
      });
      setActive(payload);
      setScreen("chat");
      setLastCharacterId(characterId);
      localStorage.setItem("lingjing:recent-ui", JSON.stringify({ lastCharacterId: characterId }));
      await refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "无法打开会话");
    } finally { setOpening(null); }
  }

  async function openCharacter(characterId: string, newChat = false) {
    const preference = data?.chatModes.find((item) => item.characterId === characterId);
    if (!preference) {
      setModePicker({ characterId, newChat });
      return;
    }
    await openCharacterNow(characterId, newChat);
  }

  async function openConversationNow(id: string) {
    setOpening(id);
    try {
      const payload = await requestJson<ConversationPayload>(`/api/conversations?id=${encodeURIComponent(id)}`);
      setActive(payload);
      setScreen("chat");
    } catch (error) { setNotice(error instanceof Error ? error.message : "无法载入会话"); }
    finally { setOpening(null); }
  }

  async function openConversation(id: string) {
    const conversation = data?.conversations.find((item) => item.id === id);
    if (conversation && !data?.chatModes.find((item) => item.characterId === conversation.characterId)) {
      setModePicker({ characterId: conversation.characterId, conversationId: id });
      return;
    }
    await openConversationNow(id);
  }

  async function chooseMode(mode: InteractionMode) {
    if (!modePicker || modeSaving) return;
    const request = modePicker;
    setModeSaving(true);
    setNotice("");
    try {
      const result = await requestJson<{ preference: DailyChatMode }>("/api/chat-mode", {
        method: "POST",
        body: JSON.stringify({ characterId: request.characterId, mode }),
      });
      setData((current) => current ? {
        ...current,
        chatModes: [...current.chatModes.filter((item) => item.characterId !== request.characterId), result.preference],
      } : current);
      setModePicker(null);
      if (request.conversationId) await openConversationNow(request.conversationId);
      else await openCharacterNow(request.characterId, request.newChat);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "无法保存今天的相处方式");
    } finally { setModeSaving(false); }
  }

  async function sendMessage() {
    if (!active || !draft.trim() || sending) return;
    const content = draft.trim();
    const optimistic: ChatMessage = { id: "sending", role: "user", content, cost: 0, createdAt: new Date().toISOString() };
    setDraft("");
    setSending(true);
    setNotice("");
    setActive((current) => current ? { ...current, messages: [...current.messages, optimistic] } : current);
    try {
      const result = await requestJson<{ userMessage: ChatMessage; assistantMessage: ChatMessage; credits: number; cost: number }>("/api/chat", {
        method: "POST",
        body: JSON.stringify({ conversationId: active.conversation.id, content }),
      });
      setActive((current) => current ? {
        ...current,
        messages: [...current.messages.filter((message) => message.id !== "sending"), result.userMessage, result.assistantMessage],
      } : current);
      setData((current) => current?.user ? { ...current, user: { ...current.user, credits: result.credits } } : current);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "发送失败");
      try {
        const synced = await requestJson<ConversationPayload>(`/api/conversations?id=${encodeURIComponent(active.conversation.id)}`);
        setActive(synced);
      } catch { setActive((current) => current ? { ...current, messages: current.messages.filter((message) => message.id !== "sending") } : current); }
    } finally { setSending(false); }
  }

  function composerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  }

  async function topup(amount: number) {
    try {
      const result = await requestJson<{ credits: number }>("/api/wallet", { method: "POST", body: JSON.stringify({ amount }) });
      setData((current) => current?.user ? { ...current, user: { ...current.user, credits: result.credits } } : current);
      setTopupOpen(false);
      setNotice(`演示充值成功：+${amount} 灵感值（未发生真实支付）`);
    } catch (error) { setNotice(error instanceof Error ? error.message : "充值失败"); }
  }

  if (!data) return <div className="loading-page"><div className="brand-seal">境</div><p>正在打开灵境…</p></div>;
  if (!data.user) return (
    <main className="auth-page">
      <section className="auth-story">
        <Link className="wordmark light" href="/">灵境 <small>LINGJING</small></Link>
        <div className="auth-story-copy">
          <span className="eyebrow light">你的故事，从一句你好开始</span>
          <h1>遇见一个<br /><em>愿意记住你</em>的人</h1>
          <p>三位性格迥异的角色，三段只属于你的故事。服务端记住每次对话，下次见面无需重新认识。</p>
        </div>
        <div className="auth-role-stack">
          {data.characters.map((character) => <div className={`mini-role accent-${character.accent}`} key={character.id}><span>{character.avatar}</span><div><b>{character.name}</b><small>{character.tagline}</small></div></div>)}
        </div>
        <div className="auth-demo-note"><i /> {data.demoAccountsEnabled ? "本地试用" : "公网试用"} · 当前使用 {data.provider}</div>
      </section>
      <section className="auth-panel">
        <div className="mobile-wordmark">灵境</div>
        <div className="auth-box">
          <div className="auth-heading"><span>{authMode === "login" ? "欢迎回来" : "初次见面"}</span><h2>{authMode === "login" ? "继续你的故事" : "创建一个体验账号"}</h2><p>{authMode === "login" ? "登录后，会从你与角色的最近一次对话继续。" : "新账号会获得 2,000 点演示额度。"}</p></div>
          <form onSubmit={submitAuth}>
            {authMode === "register" && <label>你的称呼<input name="name" placeholder="角色会这样称呼你" required /></label>}
            <label>邮箱<input name="email" type="email" placeholder="you@example.com" required /></label>
            <label>密码<input name="password" type="password" placeholder="至少 6 位" minLength={6} required /></label>
            {authError && <p className="form-error">{authError}</p>}
            <button className="primary-button wide" disabled={authBusy}>{authBusy ? "请稍候…" : authMode === "login" ? "登录并继续" : "注册并进入"}<span>→</span></button>
          </form>
          <div className="auth-switch">{authMode === "login" ? "还没有账号？" : "已经注册？"}<button onClick={() => setAuthMode(authMode === "login" ? "register" : "login")}>{authMode === "login" ? "创建账号" : "返回登录"}</button></div>
          {data.demoAccountsEnabled && <><div className="demo-divider"><span>或使用演示账号</span></div><div className="demo-logins"><button disabled={authBusy} onClick={() => quickLogin("demo@lingjing.local")}><b>体验用户</b><small>直接进入选角页</small></button><button disabled={authBusy} onClick={() => quickLogin("admin@lingjing.local", true)}><b>管理员</b><small>打开独立后台</small></button></div><p className="credential-hint">演示账号统一密码：demo1234</p></>}
        </div>
      </section>
    </main>
  );

  const user = data.user;
  const recentByCharacter = new Map(data.conversations.map((conversation) => [conversation.characterId, conversation]));
  const modeByCharacter = new Map(data.chatModes.map((preference) => [preference.characterId, preference]));
  const activeMode = active ? modeByCharacter.get(active.character.id) : undefined;
  const activeModeOption = modeOptions.find((option) => option.id === activeMode?.mode);
  const pickerCharacter = modePicker ? data.characters.find((character) => character.id === modePicker.characterId) : undefined;
  return (
    <main className="app-shell">
      <aside className="app-sidebar">
        <Link className="wordmark" href="/">灵境 <small>LINGJING</small></Link>
        <nav>
          <button className={screen === "explore" ? "active" : ""} onClick={() => setScreen("explore")}><span>⌁</span>发现角色</button>
          <div className="nav-caption">最近对话</div>
          {data.conversations.slice(0, 6).map((conversation) => <button className={active?.conversation.id === conversation.id ? "active recent" : "recent"} key={conversation.id} onClick={() => openConversation(conversation.id)}><i>{conversation.characterAvatar}</i><span><b>{conversation.characterName}</b><small>{conversation.preview.replaceAll("\n", " ").slice(0, 18) || "开始对话"}</small></span></button>)}
          {!data.conversations.length && <p className="empty-recent">选一个角色，第一段故事会出现在这里。</p>}
        </nav>
        <div className="sidebar-bottom">
          <div className="quota-card"><small>演示额度</small><b>{user.credits.toLocaleString()} <em>灵感值</em></b><div><span style={{ width: `${Math.min(100, user.credits / 20)}%` }} /></div><button onClick={() => setTopupOpen(true)}>＋ 演示充值</button></div>
          {user.role === "admin" && <Link className="admin-link" href="/admin">进入管理后台 ↗</Link>}
          <div className="user-chip"><span>{user.name.slice(0, 1)}</span><div><b>{user.name}</b><small>{user.email}</small></div><button title="退出登录" onClick={logout}>↪</button></div>
        </div>
      </aside>

      {screen === "explore" || !active ? (
        <section className="explore-view">
          <header className="mobile-appbar"><span className="wordmark">灵境</span><button onClick={() => setTopupOpen(true)}>{user.credits} 点</button></header>
          <div className="explore-head"><div><span className="eyebrow">CHOOSE YOUR STORY</span><h1>今天，想和谁见面？</h1><p>每个角色都有独立的记忆与故事。再次进入时，将默认继续最近的对话。</p></div><div className="engine-pill"><i /> {data.provider}<small>{data.demoAccountsEnabled ? "本地试用模式" : "公网试用模式"}</small></div></div>
          {notice && <div className="notice">{notice}<button onClick={() => setNotice("")}>×</button></div>}
          <div className="character-grid">
            {data.characters.map((character, index) => {
              const recent = recentByCharacter.get(character.id);
              const dailyMode = modeByCharacter.get(character.id);
              const dailyModeOption = modeOptions.find((option) => option.id === dailyMode?.mode);
              return <button type="button" className={`character-card accent-${character.accent}`} key={character.id} onClick={() => openCharacter(character.id)}>
                <div className="character-visual"><span className="card-number">0{index + 1}</span><div className="portrait-letter">{character.avatar}</div><div className="visual-label">{index === 0 ? "倾听" : index === 1 ? "拉扯" : "出发"}</div></div>
                <div className="character-info"><div className="character-title"><div><h2>{character.name}</h2><p>{character.tagline}</p></div><span className="character-arrow" aria-hidden="true">{opening === character.id ? "…" : "↗"}</span></div><p className="presentation">{character.presentation}</p><div className="trait-row">{character.personality.split(/[、，]/).slice(0, 3).map((trait) => <span key={trait}>{trait.slice(0, 6)}</span>)}</div>{dailyModeOption && <div className="daily-mode-tag"><i /> 今日 · {dailyModeOption.title}</div>}<footer><span>{recent ? `上次对话 · ${timeLabel(recent.updatedAt)}` : "还未认识"}</span><b>{recent ? "继续故事" : "初次见面"} →</b></footer></div>
                {lastCharacterId === character.id && <span className="last-viewed">最近访问</span>}
              </button>;
            })}
          </div>
          <p className="explore-footnote">对话由角色设定驱动 · 试用阶段使用 Mock 回复 · 聊天内容保存在服务端</p>
        </section>
      ) : (
        <section className="chat-view">
          <header className="chat-header"><button className="back-button" onClick={() => setScreen("explore")}>←</button><div className={`chat-avatar accent-${active.character.accent}`}>{active.character.avatar}<i /></div><div className="chat-identity"><h2>{active.character.name}</h2><p>{active.character.tagline}</p></div>{activeMode && activeModeOption && <div className="active-mode-pill"><span>{activeModeOption.title}</span><small>{modeExpiryLabel(activeMode.expiresAt)}</small></div>}<div className="chat-meta"><span><i /> {data.provider}</span><button onClick={() => openCharacter(active.character.id, true)}>＋ 新对话</button></div></header>
          <div className="chat-stage">
            <div className="chat-date"><span>故事继续</span></div>
            {active.messages.map((message) => <div className={`message-row ${message.role}`} key={message.id}>{message.role === "assistant" && <div className={`message-avatar accent-${active.character.accent}`}>{active.character.avatar}</div>}<div className="message-wrap"><div className="message-bubble">{message.content.split("\n").map((line, index) => <span key={index}>{line || <br />}</span>)}</div>{message.role === "assistant" && message.cost > 0 && <small>本次消耗 {message.cost} 灵感值</small>}</div>{message.role === "user" && <div className="message-avatar user">{user.name.slice(0, 1)}</div>}</div>)}
            {sending && <div className="message-row assistant"><div className={`message-avatar accent-${active.character.accent}`}>{active.character.avatar}</div><div className="typing"><i /><i /><i /></div></div>}
            <div ref={messageEnd} />
          </div>
          <div className="composer-wrap">{notice && <div className="composer-notice">{notice}<button onClick={() => setNotice("")}>×</button></div>}<div className="composer"><textarea value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={composerKeyDown} placeholder={`对${active.character.name}说点什么…`} rows={1} maxLength={1200} /><div className="composer-actions"><span>Enter 发送 · Shift+Enter 换行</span><button onClick={sendMessage} disabled={!draft.trim() || sending}>↑</button></div></div><p>角色回复为演示生成内容，请勿将其视作医疗、法律或其他专业建议。</p></div>
        </section>
      )}

      {modePicker && pickerCharacter && <div className="modal-backdrop mode-backdrop"><section className="mode-modal"><button type="button" className="mode-close" aria-label="暂时不选择" onClick={() => setModePicker(null)}>×</button><div className={`mode-character accent-${pickerCharacter.accent}`}>{pickerCharacter.avatar}</div><span className="mode-kicker">TODAY&apos;S RHYTHM · 24H</span><h2>今天，想怎么和{pickerCharacter.name}相处？</h2><p>选择会决定角色今天回应你的方式和文字长度。保存后 24 小时内保持不变，到期后可以重新选择。</p><div className="mode-options">{modeOptions.map((option, index) => <button type="button" disabled={modeSaving} key={option.id} onClick={() => chooseMode(option.id)}><span className="mode-index">0{index + 1}</span><div><small>{option.eyebrow}</small><b>{option.title}</b><p>{option.description}</p></div><aside><span>{option.length}</span><i>{Array.from({ length: 3 }, (_, bar) => <em className={bar < option.bars ? "filled" : ""} key={bar} />)}</i></aside></button>)}</div><div className="mode-lock-note"><i>⌛</i><span><b>每位角色独立选择</b><small>这项偏好保存在服务端，不会因刷新页面而改变。</small></span></div></section></div>}
      {topupOpen && <div className="modal-backdrop"><section className="topup-modal"><button className="modal-close" onClick={() => setTopupOpen(false)}>×</button><span className="demo-badge">DEMO · 不会产生真实扣款</span><h2>补充一点灵感</h2><p>选择演示额度包，用于验证余额增加与对话消耗流程。</p><div className="topup-options">{[[300,"一杯茶的时间"],[800,"一段长谈"],[2000,"慢慢认识"]].map(([amount,label]) => <button key={amount} onClick={() => topup(Number(amount))}><span>＋{amount}</span><b>{label}</b><small>¥ 0.00 · 演示</small></button>)}</div><div className="payment-seam"><b>正式版支付预留</b><span>微信支付 / 支付宝</span><p>上线前需完成商户进件，并在服务端验证签名回调。</p></div></section></div>}
    </main>
  );
}
