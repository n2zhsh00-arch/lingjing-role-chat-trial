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
          adminName: fields.get("adminName"),
          adminEmail: fields.get("adminEmail"),
          password: fields.get("password"),
          confirmation: fields.get("confirmation"),
        }),
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) throw new Error(payload.error || "密码重置失败");
      setToken("");
      setComplete(true);
      setMessage("最高管理员已创建，所有旧的管理员登录会话均已退出。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "密码重置失败");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="admin-login-page reset-password-page">
      <section className="admin-login-brand">
        <Link href="/" className="admin-wordmark">灵境 <small>OWNER SETUP</small></Link>
        <div><span>一次性所有者入口</span><h1>创建你的<br />最高管理员。</h1><p>创建凭证只保存在本次浏览器内存中。你填写的账户与密码不会进入聊天、源码、Git 或安卓安装包。</p></div>
        <Link className="back-customer" href="/admin">← 返回后台登录</Link>
      </section>
      <section className="admin-login-panel reset-password-panel">
        {!ready ? <p>正在检查重置凭证…</p> : complete ? (
          <div className="reset-complete"><span>✓</span><h2>最高管理员已创建</h2><p>{message}</p><Link className="admin-primary" href="/admin">使用新账户登录 →</Link></div>
        ) : token ? (
          <form onSubmit={resetPassword}>
            <span className="admin-kicker">OWNER ADMIN SETUP</span>
            <h2>创建最高管理员账户</h2>
            <p>登录账户使用邮箱格式。创建后，这组账户与密码拥有本系统最高管理权限。</p>
            <label>管理员名称<input name="adminName" type="text" minLength={2} maxLength={30} autoComplete="name" placeholder="例如：灵境所有者" required /></label>
            <label>登录邮箱（管理员账户）<input name="adminEmail" type="email" maxLength={160} autoComplete="username" placeholder="name@example.com" required /></label>
            <label>新密码<input name="password" type="password" minLength={12} autoComplete="new-password" required /></label>
            <label>再次输入<input name="confirmation" type="password" minLength={12} autoComplete="new-password" required /></label>
            {message && <div className="admin-error">{message}</div>}
            <button className="admin-primary" disabled={submitting}>{submitting ? "正在安全创建…" : "创建最高管理员 →"}</button>
            <small className="reset-security-note">成功后，此链接立即失效，旧管理员会话全部撤销，其他管理员权限也会被取消。</small>
          </form>
        ) : (
          <div className="reset-complete reset-invalid"><span>!</span><h2>缺少创建凭证</h2><p>请使用刚生成的一次性完整链接打开此页面。</p><Link className="admin-primary" href="/admin">返回后台登录</Link></div>
        )}
      </section>
    </main>
  );
}
