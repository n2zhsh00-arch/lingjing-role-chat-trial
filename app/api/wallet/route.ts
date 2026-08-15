import { requireUser } from "../../../lib/auth";
import { ensureDatabase, getDatabase } from "../../../lib/database";
import { routeError } from "../../../lib/http";
import { newId } from "../../../lib/security";

const demoPackages = new Set([300, 800, 2000]);

export async function POST(request: Request) {
  try {
    await ensureDatabase();
    const user = await requireUser(request);
    const payload = await request.json() as { amount?: unknown };
    const amount = Number(payload.amount);
    if (!demoPackages.has(amount)) return Response.json({ error: "无效的演示充值档位" }, { status: 400 });
    const database = getDatabase();
    await database.batch([
      database.prepare("UPDATE users SET credits = credits + ? WHERE id = ?").bind(amount, user.id),
      database.prepare("INSERT INTO credit_ledger (id, user_id, delta, kind, note) VALUES (?, ?, ?, 'demo_topup', ?)")
        .bind(newId("credit"), user.id, amount, "演示充值（未发生真实支付）"),
    ]);
    const balance = await database.prepare("SELECT credits FROM users WHERE id = ?").bind(user.id).first<{ credits: number }>();
    return Response.json({ credits: balance?.credits ?? user.credits + amount, demo: true });
  } catch (error) {
    return routeError(error);
  }
}
