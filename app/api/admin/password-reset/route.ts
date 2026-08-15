import { ensureDatabase, getDatabase, getRuntimeEnv } from "../../../../lib/database";
import { routeError } from "../../../../lib/http";
import { constantTimeEqual, hashPassword, sha256Base64Url } from "../../../../lib/security";

const MIN_PASSWORD_LENGTH = 12;
const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;

export async function POST(request: Request) {
  try {
    await ensureDatabase();
    const runtime = getRuntimeEnv();
    const expectedHash = runtime.ADMIN_RESET_TOKEN_HASH?.trim();
    const expiresAt = Date.parse(runtime.ADMIN_RESET_EXPIRES_AT ?? "");
    if (!expectedHash || !Number.isFinite(expiresAt)) {
      return Response.json({ error: "密码重置入口尚未启用" }, { status: 503 });
    }
    if (Date.now() >= expiresAt) {
      return Response.json({ error: "这个重置入口已经过期，请重新生成" }, { status: 410 });
    }

    const payload = await request.json() as Record<string, unknown>;
    const token = typeof payload.token === "string" ? payload.token : "";
    const adminName = typeof payload.adminName === "string" ? payload.adminName.trim().slice(0, 30) : "";
    const adminEmail = typeof payload.adminEmail === "string" ? payload.adminEmail.trim().toLowerCase().slice(0, 160) : "";
    const password = typeof payload.password === "string" ? payload.password : "";
    const confirmation = typeof payload.confirmation === "string" ? payload.confirmation : "";
    if (adminName.length < 2) {
      return Response.json({ error: "管理员名称至少需要 2 个字" }, { status: 400 });
    }
    if (!EMAIL_PATTERN.test(adminEmail)) {
      return Response.json({ error: "请输入有效的管理员登录邮箱" }, { status: 400 });
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      return Response.json({ error: `新密码至少需要 ${MIN_PASSWORD_LENGTH} 位` }, { status: 400 });
    }
    if (password !== confirmation) {
      return Response.json({ error: "两次输入的密码不一致" }, { status: 400 });
    }

    const tokenHash = await sha256Base64Url(token);
    if (!constantTimeEqual(tokenHash, expectedHash)) {
      return Response.json({ error: "重置凭证无效" }, { status: 403 });
    }

    const database = getDatabase();
    const consumed = await database.prepare(
      "SELECT token_hash FROM admin_password_resets WHERE token_hash = ?",
    ).bind(tokenHash).first();
    if (consumed) return Response.json({ error: "这个重置入口已经使用过" }, { status: 410 });

    const admin = await database.prepare(
      "SELECT id FROM users WHERE id = 'user_admin' AND role = 'admin'",
    ).first<{ id: string }>();
    if (!admin) return Response.json({ error: "管理员账户尚未初始化" }, { status: 503 });
    const emailOwner = await database.prepare(
      "SELECT id FROM users WHERE email = ? AND id <> ?",
    ).bind(adminEmail, admin.id).first();
    if (emailOwner) return Response.json({ error: "这个邮箱已被其他账户使用" }, { status: 409 });

    const passwordRecord = await hashPassword(password);
    try {
      await database.batch([
        database.prepare("INSERT INTO admin_password_resets (token_hash) VALUES (?)").bind(tokenHash),
        database.prepare("DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE role = 'admin')"),
        database.prepare("UPDATE users SET role = 'user' WHERE role = 'admin' AND id <> ?").bind(admin.id),
        database.prepare(
          "UPDATE users SET email = ?, name = ?, password_hash = ?, password_salt = ?, role = 'admin' WHERE id = ?",
        ).bind(adminEmail, adminName, passwordRecord.hash, passwordRecord.salt, admin.id),
      ]);
    } catch {
      const alreadyConsumed = await database.prepare(
        "SELECT token_hash FROM admin_password_resets WHERE token_hash = ?",
      ).bind(tokenHash).first();
      if (alreadyConsumed) return Response.json({ error: "这个重置入口已经使用过" }, { status: 410 });
      throw new Error("管理员密码更新失败");
    }

    return Response.json({ created: true });
  } catch (error) {
    return routeError(error);
  }
}
