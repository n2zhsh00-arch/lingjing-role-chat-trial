import { requireUser } from "../../../lib/auth";
import { getChatProvider, type ProviderCharacter, type ProviderMessage } from "../../../lib/chat-provider";
import { ensureDatabase, getDatabase } from "../../../lib/database";
import { cleanText, routeError } from "../../../lib/http";
import { newId } from "../../../lib/security";
import type { InteractionMode } from "../../../lib/types";

type ChatContext = Omit<ProviderCharacter, "interactionMode"> & { conversationId: string; interactionMode: InteractionMode | null };

export async function POST(request: Request) {
  try {
    await ensureDatabase();
    const user = await requireUser(request);
    const payload = await request.json() as Record<string, unknown>;
    const conversationId = cleanText(payload.conversationId, 100);
    const content = cleanText(payload.content, 1200);
    if (!content) return Response.json({ error: "先写点什么再发送吧" }, { status: 400 });
    if (user.credits < 20) return Response.json({ error: "体验额度不足，请先进行演示充值" }, { status: 402 });

    const database = getDatabase();
    const context = await database.prepare(
      `SELECT c.id AS conversationId, ch.id, ch.name, ch.personality,
        ch.speech_habits AS speechHabits, ch.chat_style AS chatStyle, ch.system_prompt AS systemPrompt,
        p.mode AS interactionMode
       FROM conversations c JOIN characters ch ON ch.id = c.character_id
       LEFT JOIN daily_chat_preferences p ON p.user_id = c.user_id AND p.character_id = ch.id AND p.expires_at > ?
       WHERE c.id = ? AND c.user_id = ?`,
    ).bind(new Date().toISOString(), conversationId, user.id).first<ChatContext>();
    if (!context) return Response.json({ error: "会话不存在" }, { status: 404 });
    if (!context.interactionMode) return Response.json({ error: "请先选择今天与这个角色的相处方式" }, { status: 409 });

    const userMessageId = newId("msg");
    await database.prepare(
      "INSERT INTO messages (id, conversation_id, role, content, cost) VALUES (?, ?, 'user', ?, 0)",
    ).bind(userMessageId, conversationId, content).run();

    const { results: newestFirst } = await database.prepare(
      `SELECT role, content FROM messages WHERE conversation_id = ?
       ORDER BY created_at DESC, rowid DESC LIMIT 24`,
    ).bind(conversationId).all<ProviderMessage>();
    const history = [...newestFirst].reverse();
    const provider = getChatProvider();
    const providerCharacter: ProviderCharacter = { ...context, interactionMode: context.interactionMode };
    let reply: string;
    try {
      reply = await provider.reply(providerCharacter, history);
    } catch (providerError) {
      console.error(providerError);
      return Response.json({ error: "角色暂时没有接上这句话。你的消息已保存，可以稍后重试。" }, { status: 502 });
    }

    const cost = Math.min(120, Math.max(12, Math.ceil((content.length + reply.length) / 6)));
    const latestBalance = await database.prepare("SELECT credits FROM users WHERE id = ?").bind(user.id).first<{ credits: number }>();
    if (!latestBalance || latestBalance.credits < cost) return Response.json({ error: "本次回复所需额度不足，消息已保存" }, { status: 402 });
    const assistantMessageId = newId("msg");
    await database.batch([
      database.prepare("INSERT INTO messages (id, conversation_id, role, content, cost) VALUES (?, ?, 'assistant', ?, ?)")
        .bind(assistantMessageId, conversationId, reply, cost),
      database.prepare("UPDATE conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?").bind(conversationId),
      database.prepare("UPDATE users SET credits = credits - ? WHERE id = ?").bind(cost, user.id),
      database.prepare("INSERT INTO credit_ledger (id, user_id, delta, kind, note) VALUES (?, ?, ?, 'chat_usage', ?)")
        .bind(newId("credit"), user.id, -cost, `${context.name} 对话消耗（${provider.name}）`),
    ]);

    return Response.json({
      userMessage: { id: userMessageId, role: "user", content, cost: 0, createdAt: new Date().toISOString() },
      assistantMessage: { id: assistantMessageId, role: "assistant", content: reply, cost, createdAt: new Date().toISOString() },
      credits: latestBalance.credits - cost,
      cost,
      provider: provider.name,
    });
  } catch (error) {
    return routeError(error);
  }
}
