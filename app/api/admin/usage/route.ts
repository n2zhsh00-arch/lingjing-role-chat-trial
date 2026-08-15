import { requireAdmin } from "../../../../lib/auth";
import { getBillingSettings } from "../../../../lib/billing";
import { ensureDatabase, getDatabase } from "../../../../lib/database";
import { routeError } from "../../../../lib/http";

export async function GET(request: Request) {
  try {
    await ensureDatabase();
    await requireAdmin(request);
    const database = getDatabase();
    const [totals, perUser, recentEvents, billing] = await Promise.all([
      database.prepare(
        `SELECT COUNT(*) AS calls, COALESCE(SUM(input_tokens), 0) AS inputTokens,
          COALESCE(SUM(output_tokens), 0) AS outputTokens,
          COALESCE(SUM(credits_charged), 0) AS creditsBilled
         FROM usage_events`,
      ).first(),
      database.prepare(
        `SELECT u.id AS userId, u.name, u.email, u.credits,
          COUNT(ue.id) AS calls, COALESCE(SUM(ue.input_tokens), 0) AS inputTokens,
          COALESCE(SUM(ue.output_tokens), 0) AS outputTokens,
          COALESCE(SUM(ue.credits_charged), 0) AS creditsBilled
         FROM users u LEFT JOIN usage_events ue ON ue.user_id = u.id
         WHERE u.role = 'user' GROUP BY u.id ORDER BY creditsBilled DESC, u.created_at DESC`,
      ).all(),
      database.prepare(
        `SELECT ue.id, ue.provider, ue.model, ue.input_tokens AS inputTokens,
          ue.output_tokens AS outputTokens, ue.credits_charged AS creditsCharged,
          ue.status, ue.created_at AS createdAt, u.name AS userName, u.email AS userEmail
         FROM usage_events ue JOIN users u ON u.id = ue.user_id
         ORDER BY ue.created_at DESC, ue.rowid DESC LIMIT 100`,
      ).all(),
      getBillingSettings(),
    ]);
    return Response.json({ totals, perUser: perUser.results, recentEvents: recentEvents.results, billing });
  } catch (error) {
    return routeError(error);
  }
}

export async function POST(request: Request) {
  try {
    await ensureDatabase();
    await requireAdmin(request);
    const payload = await request.json() as Record<string, unknown>;
    const inputCreditsPer1k = Number(payload.inputCreditsPer1k);
    const outputCreditsPer1k = Number(payload.outputCreditsPer1k);
    const minimumCharge = Number(payload.minimumCharge);
    if (![inputCreditsPer1k, outputCreditsPer1k, minimumCharge].every((value) => Number.isSafeInteger(value) && value >= 0 && value <= 100_000)) {
      return Response.json({ error: "计费参数必须是 0 至 100,000 的整数" }, { status: 400 });
    }
    await getDatabase().prepare(
      `INSERT INTO billing_settings (id, input_credits_per_1k, output_credits_per_1k, minimum_charge, updated_at)
       VALUES ('default', ?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(id) DO UPDATE SET input_credits_per_1k = excluded.input_credits_per_1k,
         output_credits_per_1k = excluded.output_credits_per_1k,
         minimum_charge = excluded.minimum_charge, updated_at = CURRENT_TIMESTAMP`,
    ).bind(inputCreditsPer1k, outputCreditsPer1k, minimumCharge).run();
    return Response.json({ billing: await getBillingSettings(), message: "演示计费规则已更新" });
  } catch (error) {
    return routeError(error);
  }
}
