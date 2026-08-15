import { requireAdmin } from "../../../../lib/auth";
import { ensureDatabase, getDatabase } from "../../../../lib/database";
import { cleanText, routeError } from "../../../../lib/http";
import { hashPassword, newId } from "../../../../lib/security";

type AdminUserRow = {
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

async function listUsers() {
  const { results } = await getDatabase().prepare(
    `SELECT u.id, u.email, u.name, u.role, u.credits, u.created_at AS createdAt,
      (SELECT COUNT(*) FROM conversations c WHERE c.user_id = u.id) AS conversationCount,
      COALESCE((SELECT SUM(ue.input_tokens) FROM usage_events ue WHERE ue.user_id = u.id), 0) AS inputTokens,
      COALESCE((SELECT SUM(ue.output_tokens) FROM usage_events ue WHERE ue.user_id = u.id), 0) AS outputTokens,
      COALESCE((SELECT SUM(ue.credits_charged) FROM usage_events ue WHERE ue.user_id = u.id), 0) AS creditsBilled
     FROM users u
     ORDER BY u.created_at DESC`,
  ).all<AdminUserRow>();
  return results;
}

export async function GET(request: Request) {
  try {
    await ensureDatabase();
    const user = await requireAdmin(request);
    return Response.json({ user, users: await listUsers() });
  } catch (error) {
    return routeError(error);
  }
}

export async function POST(request: Request) {
  try {
    await ensureDatabase();
    const admin = await requireAdmin(request);
    const payload = await request.json() as Record<string, unknown>;
    const userId = cleanText(payload.userId, 100);
    const action = cleanText(payload.action, 30);
    const database = getDatabase();
    const target = await database.prepare(
      "SELECT id, role, credits FROM users WHERE id = ?",
    ).bind(userId).first<{ id: string; role: string; credits: number }>();
    if (!target) return Response.json({ error: "用户不存在" }, { status: 404 });
    if (target.role === "admin") return Response.json({ error: "最高管理员资料请使用专属安全设置入口修改" }, { status: 403 });

    if (action === "profile") {
      const name = cleanText(payload.name, 60);
      const email = cleanText(payload.email, 160).toLowerCase();
      if (!name || !/^\S+@\S+\.\S+$/.test(email)) return Response.json({ error: "请填写有效的姓名和邮箱" }, { status: 400 });
      await database.prepare("UPDATE users SET name = ?, email = ? WHERE id = ?").bind(name, email, userId).run();
    } else if (action === "password") {
      const password = typeof payload.password === "string" ? payload.password : "";
      if (password.length < 12) return Response.json({ error: "新密码至少需要 12 位" }, { status: 400 });
      const record = await hashPassword(password);
      await database.batch([
        database.prepare("UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?").bind(record.hash, record.salt, userId),
        database.prepare("DELETE FROM sessions WHERE user_id = ?").bind(userId),
      ]);
    } else if (action === "credit") {
      const delta = Number(payload.delta);
      const note = cleanText(payload.note, 240) || "管理员手工调整";
      if (!Number.isSafeInteger(delta) || delta === 0 || Math.abs(delta) > 1_000_000) {
        return Response.json({ error: "额度调整必须是 ±1 至 1,000,000 的整数" }, { status: 400 });
      }
      if (target.credits + delta < 0) return Response.json({ error: "扣减后余额不能为负数" }, { status: 400 });
      await database.batch([
        database.prepare("UPDATE users SET credits = credits + ? WHERE id = ?").bind(delta, userId),
        database.prepare(
          "INSERT INTO credit_ledger (id, user_id, delta, kind, note) VALUES (?, ?, ?, 'admin_adjustment', ?)",
        ).bind(newId("credit"), userId, delta, `${note}（操作管理员：${admin.id}）`),
      ]);
    } else {
      return Response.json({ error: "不支持的管理操作" }, { status: 400 });
    }

    return Response.json({ users: await listUsers(), message: "已保存并立即生效" });
  } catch (error) {
    return routeError(error);
  }
}
