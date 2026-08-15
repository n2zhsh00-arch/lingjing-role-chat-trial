import { getCurrentUser } from "../../../lib/auth";
import { ensureDatabase, getDatabase } from "../../../lib/database";
import { getProviderLabel } from "../../../lib/chat-provider";
import { routeError } from "../../../lib/http";
import type { CharacterPublic, ConversationSummary } from "../../../lib/types";

type CharacterRow = Omit<CharacterPublic, "isPublished"> & { isPublished: number };

export async function GET(request: Request) {
  try {
    await ensureDatabase();
    const database = getDatabase();
    const { results: characterRows } = await database.prepare(
      `SELECT id, name, avatar, accent, tagline, presentation, background, personality,
        speech_habits AS speechHabits, chat_style AS chatStyle, greeting,
        is_published AS isPublished
       FROM characters WHERE is_published = 1 ORDER BY created_at ASC`,
    ).all<CharacterRow>();
    const characters = characterRows.map((row: CharacterRow) => ({ ...row, isPublished: Boolean(row.isPublished) }));
    const user = await getCurrentUser(request);
    let conversations: ConversationSummary[] = [];
    if (user) {
      const { results } = await database.prepare(
        `SELECT c.id, c.character_id AS characterId, ch.name AS characterName,
          ch.avatar AS characterAvatar, c.title, c.updated_at AS updatedAt,
          COALESCE((SELECT content FROM messages WHERE conversation_id = c.id ORDER BY created_at DESC, rowid DESC LIMIT 1), '') AS preview
         FROM conversations c JOIN characters ch ON ch.id = c.character_id
         WHERE c.user_id = ? ORDER BY c.updated_at DESC, c.rowid DESC LIMIT 20`,
      ).bind(user.id).all<ConversationSummary>();
      conversations = results;
    }
    return Response.json({ user, characters, conversations, provider: getProviderLabel(), demoMode: true });
  } catch (error) {
    return routeError(error);
  }
}
