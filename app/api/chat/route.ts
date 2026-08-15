import { requireUser } from "../../../lib/auth";
import { getChatProvider, type ProviderCharacter, type ProviderMessage, type ProviderReply } from "../../../lib/chat-provider";
import { ensureDatabase, getDatabase } from "../../../lib/database";
import { cleanText, routeError } from "../../../lib/http";
import { newId } from "../../../lib/security";
import { calculateCredits, getBillingSettings } from "../../../lib/billing";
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
    const billing = await getBillingSettings();
    if (user.credits < billing.minimumCharge) return Response.json({ error: "体验额度不足，请先联系管理员充值" }, { status: 402 });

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
    const provider = await getChatProvider();
    const providerCharacter: ProviderCharacter = { ...context, interactionMode: context.interactionMode };
    let replyResult: ProviderReply;
    try {
      replyResult = await provider.reply(providerCharacter, history);
    } catch (providerError) {
      console.error(providerError);
      return Response.json({ error: "角色暂时没有接上这句话。你的消息已保存，可以稍后重试。" }, { status: 502 });
    }

    const cost = calculateCredits(replyResult.inputTokens, replyResult.outputTokens, billing);
    const latestBalance = await database.prepare("SELECT credits FROM users WHERE id = ?").bind(user.id).first<{ credits: number }>();
    if (!latestBalance || latestBalance.credits < cost) {
      await database.prepare(
        `INSERT INTO usage_events
         (id, user_id, conversation_id, provider, model, input_tokens, output_tokens, credits_charged, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'insufficient_balance')`,
      ).bind(
        newId("usage"), user.id, conversationId, provider.name, replyResult.model,
        replyResult.inputTokens, replyResult.outputTokens,
      ).run();
      return Response.json({ error: `本次回复需要 ${cost} 点额度，当前余额不足；消息已保存` }, { status: 402 });
    }
    const assistantMessageId = newId("msg");
    await database.batch([
      database.prepare("INSERT INTO messages (id, conversation_id, role, content, cost) VALUES (?, ?, 'assistant', ?, ?)")
        .bind(assistantMessageId, conversationId, replyResult.content, cost),
      database.prepare("UPDATE conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?").bind(conversationId),
      database.prepare("UPDATE users SET credits = credits - ? WHERE id = ?").bind(cost, user.id),
      database.prepare("INSERT INTO credit_ledger (id, user_id, delta, kind, note) VALUES (?, ?, ?, 'chat_usage', ?)")
        .bind(newId("credit"), user.id, -cost, `${context.name} 对话消耗（${provider.name}）`),
      database.prepare(
        `INSERT INTO usage_events
         (id, user_id, conversation_id, provider, model, input_tokens, output_tokens, credits_charged, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'completed')`,
      ).bind(
        newId("usage"), user.id, conversationId, provider.name, replyResult.model,
        replyResult.inputTokens, replyResult.outputTokens, cost,
      ),
    ]);

    return Response.json({
      userMessage: { id: userMessageId, role: "user", content, cost: 0, createdAt: new Date().toISOString() },
      assistantMessage: { id: assistantMessageId, role: "assistant", content: replyResult.content, cost, createdAt: new Date().toISOString() },
      credits: latestBalance.credits - cost,
      cost,
      provider: provider.name,
    });
  } catch (error) {
    return routeError(error);
  }
}
