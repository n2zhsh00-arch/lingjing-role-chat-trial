"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";

export default function PasswordResetApp() {
  const handledFragment = useRef(false);
  const [token, setToken] = useState("");
  const [ready, setReady] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [complete, setComplete] = useState(false);

  useEffect(() => {
    if (handledFragment.current) return;
    handledFragment.current = true;
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    setToken(fragment.get("token") ?? "");
    if (window.location.hash) window.history.replaceState(null, "", window.location.pathname);
    setReady(true);
  }, []);

  async function resetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setSubmitting(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/password-reset", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          token,
          password: fields.get("password"),
          confirmation: fields.get("confirmation"),
        }),
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) throw new Error(payload.error || "密码重置失败");
      setToken("");
      setComplete(true);
      setMessage("密码已更新，所有旧的管理员登录会话均已退出。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "密码重置失败");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="admin-login-page reset-password-page">
      <section className="admin-login-brand">
        <Link href="/" className="admin-wordmark">灵境 <small>SECURE RECOVERY</small></Link>
        <div><span>一次性安全入口</span><h1>重新掌握<br />后台访问权。</h1><p>重置凭证只保存在本次浏览器内存中，不会写入页面地址、源码、Git 或安卓安装包。</p></div>
        <Link className="back-customer" href="/admin">← 返回后台登录</Link>
      </section>
      <section className="admin-login-panel reset-password-panel">
        {!ready ? <p>正在检查重置凭证…</p> : complete ? (
          <div className="reset-complete"><span>✓</span><h2>新密码已经生效</h2><p>{message}</p><Link className="admin-primary" href="/admin">前往后台登录 →</Link></div>
        ) : token ? (
          <form onSubmit={resetPassword}>
            <span className="admin-kicker">OWNER PASSWORD RESET</span>
            <h2>设置新的管理员密码</h2>
            <p>请使用至少 12 位、未在其他网站使用过的密码，并保存到你的密码管理器。</p>
            <label>新密码<input name="password" type="password" minLength={12} autoComplete="new-password" required /></label>
            <label>再次输入<input name="confirmation" type="password" minLength={12} autoComplete="new-password" required /></label>
            {message && <div className="admin-error">{message}</div>}
            <button className="admin-primary" disabled={submitting}>{submitting ? "正在安全更新…" : "确认重置密码 →"}</button>
            <small className="reset-security-note">成功后，此链接立即失效，所有既有后台会话也会被撤销。</small>
          </form>
        ) : (
          <div className="reset-complete reset-invalid"><span>!</span><h2>缺少重置凭证</h2><p>请使用刚生成的一次性完整链接打开此页面。</p><Link className="admin-primary" href="/admin">返回后台登录</Link></div>
        )}
      </section>
    </main>
  );
}
