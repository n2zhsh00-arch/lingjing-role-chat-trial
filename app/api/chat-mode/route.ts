import { requireUser } from "../../../lib/auth";
import { ensureDatabase, getDatabase } from "../../../lib/database";
import { cleanText, routeError } from "../../../lib/http";
import { newId } from "../../../lib/security";
import type { DailyChatMode, InteractionMode } from "../../../lib/types";

const validModes = new Set<InteractionMode>(["character_leads", "balanced", "user_leads"]);

export async function POST(request: Request) {
  try {
    await ensureDatabase();
    const user = await requireUser(request);
    const payload = await request.json() as Record<string, unknown>;
    const characterId = cleanText(payload.characterId, 100);
    const mode = cleanText(payload.mode, 30) as InteractionMode;
    if (!validModes.has(mode)) return Response.json({ error: "请选择一种有效的相处方式" }, { status: 400 });

    const database = getDatabase();
    const character = await database.prepare(
      "SELECT id FROM characters WHERE id = ? AND is_published = 1",
    ).bind(characterId).first<{ id: string }>();
    if (!character) return Response.json({ error: "角色不存在或尚未发布" }, { status: 404 });

    const current = await database.prepare(
      `SELECT character_id AS characterId, mode, selected_at AS selectedAt, expires_at AS expiresAt
       FROM daily_chat_preferences WHERE user_id = ? AND character_id = ?`,
    ).bind(user.id, characterId).first<DailyChatMode>();
    if (current && new Date(current.expiresAt).getTime() > Date.now()) {
      return Response.json({ error: "今天的相处方式已经选好，24 小时后可以重新选择", preference: current }, { status: 409 });
    }

    const selectedAt = new Date();
    const expiresAt = new Date(selectedAt.getTime() + 24 * 60 * 60 * 1000);
    await database.prepare(
      `INSERT INTO daily_chat_preferences (id, user_id, character_id, mode, selected_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, character_id) DO UPDATE SET
         mode = excluded.mode, selected_at = excluded.selected_at, expires_at = excluded.expires_at`,
    ).bind(newId("mode"), user.id, characterId, mode, selectedAt.toISOString(), expiresAt.toISOString()).run();

    const preference: DailyChatMode = {
      characterId,
      mode,
      selectedAt: selectedAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
    };
    return Response.json({ preference });
  } catch (error) {
    return routeError(error);
  }
}
