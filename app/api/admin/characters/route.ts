import { requireAdmin } from "../../../../lib/auth";
import { ensureDatabase, getDatabase } from "../../../../lib/database";
import { cleanText, routeError } from "../../../../lib/http";
import { newId } from "../../../../lib/security";
import type { CharacterAdmin } from "../../../../lib/types";

type CharacterAdminRow = Omit<CharacterAdmin, "isPublished"> & { isPublished: number };

async function listCharacters() {
  const { results } = await getDatabase().prepare(
    `SELECT id, name, avatar, accent, tagline, presentation, background, personality,
      speech_habits AS speechHabits, chat_style AS chatStyle, system_prompt AS systemPrompt,
      greeting, is_published AS isPublished, updated_at AS updatedAt
     FROM characters ORDER BY updated_at DESC, created_at DESC`,
  ).all<CharacterAdminRow>();
  return results.map((row: CharacterAdminRow) => ({ ...row, isPublished: Boolean(row.isPublished) }));
}

export async function GET(request: Request) {
  try {
    await ensureDatabase();
    const user = await requireAdmin(request);
    return Response.json({ user, characters: await listCharacters() });
  } catch (error) {
    return routeError(error);
  }
}

export async function POST(request: Request) {
  try {
    await ensureDatabase();
    await requireAdmin(request);
    const payload = await request.json() as Record<string, unknown>;
    const id = cleanText(payload.id, 100) || newId("char");
    const fields = {
      name: cleanText(payload.name, 40),
      avatar: cleanText(payload.avatar, 4) || "新",
      accent: cleanText(payload.accent, 20) || "violet",
      tagline: cleanText(payload.tagline, 80),
      presentation: cleanText(payload.presentation, 600),
      background: cleanText(payload.background, 1200),
      personality: cleanText(payload.personality, 800),
      speechHabits: cleanText(payload.speechHabits, 800),
      chatStyle: cleanText(payload.chatStyle, 800),
      systemPrompt: cleanText(payload.systemPrompt, 5000),
      greeting: cleanText(payload.greeting, 1200),
      isPublished: payload.isPublished === true ? 1 : 0,
    };
    if (!fields.name || !fields.tagline || !fields.background || !fields.personality || !fields.systemPrompt || !fields.greeting) {
      return Response.json({ error: "请补全名称、定位、背景、性格、系统提示词和开场白" }, { status: 400 });
    }
    const database = getDatabase();
    const exists = await database.prepare("SELECT id FROM characters WHERE id = ?").bind(id).first();
    if (exists) {
      await database.prepare(
        `UPDATE characters SET name = ?, avatar = ?, accent = ?, tagline = ?, presentation = ?,
          background = ?, personality = ?, speech_habits = ?, chat_style = ?, system_prompt = ?,
          greeting = ?, is_published = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      ).bind(
        fields.name, fields.avatar, fields.accent, fields.tagline, fields.presentation,
        fields.background, fields.personality, fields.speechHabits, fields.chatStyle,
        fields.systemPrompt, fields.greeting, fields.isPublished, id,
      ).run();
    } else {
      await database.prepare(
        `INSERT INTO characters
          (id, name, avatar, accent, tagline, presentation, background, personality, speech_habits, chat_style, system_prompt, greeting, is_published)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        id, fields.name, fields.avatar, fields.accent, fields.tagline, fields.presentation,
        fields.background, fields.personality, fields.speechHabits, fields.chatStyle,
        fields.systemPrompt, fields.greeting, fields.isPublished,
      ).run();
    }
    return Response.json({ characters: await listCharacters(), savedId: id });
  } catch (error) {
    return routeError(error);
  }
}
