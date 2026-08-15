import { requireUser } from "../../../lib/auth";
import { ensureDatabase, getDatabase } from "../../../lib/database";
import { cleanText, routeError } from "../../../lib/http";
import { newId } from "../../../lib/security";
import type { ChatMessage, CharacterPublic } from "../../../lib/types";

type ConversationRow = { id: string; characterId: string; title: string; createdAt: string; updatedAt: string };
type CharacterRow = Omit<CharacterPublic, "isPublished"> & { isPublished: number };

async function loadConversation(id: string, userId: string) {
  const database = getDatabase();
  const conversation = await database.prepare(
    `SELECT id, character_id AS characterId, title, created_at AS createdAt, updated_at AS updatedAt
     FROM conversations WHERE id = ? AND user_id = ?`,
  ).bind(id, userId).first<ConversationRow>();
  if (!conversation) return null;
  const characterRow = await database.prepare(
    `SELECT id, name, avatar, accent, tagline, presentation, background, personality,
      speech_habits AS speechHabits, chat_style AS chatStyle, greeting, is_published AS isPublished
     FROM characters WHERE id = ?`,
  ).bind(conversation.characterId).first<CharacterRow>();
  const { results: messages } = await database.prepare(
    `SELECT id, role, content, cost, created_at AS createdAt FROM messages
     WHERE conversation_id = ? ORDER BY created_at ASC, rowid ASC`,
  ).bind(id).all<ChatMessage>();
  return {
    conversation,
    character: characterRow ? { ...characterRow, isPublished: Boolean(characterRow.isPublished) } : null,
    messages,
  };
}

export async function GET(request: Request) {
  try {
    await ensureDatabase();
    const user = await requireUser(request);
    const id = cleanText(new URL(request.url).searchParams.get("id"), 100);
    if (!id) return Response.json({ error: "缺少会话编号" }, { status: 400 });
    const data = await loadConversation(id, user.id);
    if (!data) return Response.json({ error: "会话不存在" }, { status: 404 });
    return Response.json(data);
  } catch (error) {
    return routeError(error);
  }
}

export async function POST(request: Request) {
  try {
    await ensureDatabase();
    const user = await requireUser(request);
    const payload = await request.json() as Record<string, unknown>;
    const characterId = cleanText(payload.characterId, 100);
    const makeNew = payload.newChat === true;
    const database = getDatabase();
    const character = await database.prepare(
      "SELECT id, name, greeting FROM characters WHERE id = ? AND is_published = 1",
    ).bind(characterId).first<{ id: string; name: string; greeting: string }>();
    if (!character) return Response.json({ error: "角色不存在或尚未发布" }, { status: 404 });

    let conversationId: string | undefined;
    if (!makeNew) {
      const latest = await database.prepare(
        "SELECT id FROM conversations WHERE user_id = ? AND character_id = ? ORDER BY updated_at DESC, rowid DESC LIMIT 1",
      ).bind(user.id, characterId).first<{ id: string }>();
      conversationId = latest?.id;
    }
    if (!conversationId) {
      conversationId = newId("conv");
      await database.batch([
        database.prepare("INSERT INTO conversations (id, user_id, character_id, title) VALUES (?, ?, ?, ?)")
          .bind(conversationId, user.id, characterId, `和${character.name}的对话`),
        database.prepare("INSERT INTO messages (id, conversation_id, role, content, cost) VALUES (?, ?, 'assistant', ?, 0)")
          .bind(newId("msg"), conversationId, character.greeting),
      ]);
    }
    return Response.json(await loadConversation(conversationId, user.id));
  } catch (error) {
    return routeError(error);
  }
}
