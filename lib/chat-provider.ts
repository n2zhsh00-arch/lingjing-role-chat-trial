import { getRuntimeEnv } from "./database";

export type ProviderMessage = { role: "user" | "assistant"; content: string };
export type ProviderCharacter = {
  id: string;
  name: string;
  personality: string;
  speechHabits: string;
  chatStyle: string;
  systemPrompt: string;
};

export interface ChatReplyProvider {
  readonly name: "mock" | "kimi";
  reply(character: ProviderCharacter, messages: ProviderMessage[]): Promise<string>;
}

class MockReplyAdapter implements ChatReplyProvider {
  readonly name = "mock" as const;

  async reply(character: ProviderCharacter, messages: ProviderMessage[]) {
    const userMessages = messages.filter((message) => message.role === "user");
    const latest = userMessages.at(-1)?.content.trim() ?? "";
    const earlier = userMessages.at(-2)?.content.trim();
    const topic = latest.length > 34 ? `${latest.slice(0, 32)}……` : latest;

    if (character.id === "char_shenyan") {
      if (/累|难过|烦|压力|睡不着/.test(latest)) return `沈砚没有急着追问，只把茶杯往你手边推近了一点。\n\n“先别急着把自己说服。你提到‘${topic}’，此刻最难熬的是事情本身，还是你一直得装作没事？”`;
      return `沈砚看了你片刻，像是在确认你真正想说的那一层。\n\n“我记下了。关于‘${topic || "这件事"}’，你希望我先听你说完，还是陪你一起理清下一步？”`;
    }
    if (character.id === "char_xielinchuan") {
      if (/走|离开|再见|不理/.test(latest)) return `谢临川指尖一顿，偏偏还笑得若无其事。\n\n“要走可以，先把话说清楚。你方才那句‘${topic}’，本少主可没打算装作没听见。”`;
      return `谢临川挑了挑眉，把原本要递给你的东西又收回半寸。\n\n“‘${topic || "没话说"}’？行。你再哄我一句，我就勉强当真。”`;
    }
    if (/旅行|去哪|拍照|海|山/.test(latest)) return `林见鹿眼睛一下亮了，翻出相机里的两张照片给你看。\n\n“那就二选一：去看天亮前的海，或者坐最慢的那班车进山。你选路线，我负责记住今天。”`;
    return `林见鹿把你的话在嘴里轻轻重复了一遍，笑意认真了些。\n\n“‘${topic || "就坐一会儿"}’，听起来值得留一张底片。${earlier ? "而且和你刚才说的那件事，好像能接上。" : "你愿意再多告诉我一点吗？"}”`;
  }
}

class KimiReplyAdapter implements ChatReplyProvider {
  readonly name = "kimi" as const;

  async reply(character: ProviderCharacter, messages: ProviderMessage[]) {
    const runtime = getRuntimeEnv();
    if (!runtime.KIMI_API_KEY) throw new Error("KIMI_API_KEY is not configured on the server");
    const baseUrl = (runtime.KIMI_BASE_URL ?? "https://api.moonshot.cn/v1").replace(/\/$/, "");
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${runtime.KIMI_API_KEY}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: runtime.KIMI_MODEL ?? "kimi-k2.6",
        messages: [{ role: "system", content: character.systemPrompt }, ...messages],
        temperature: 0.9,
        max_tokens: 420,
      }),
    });
    if (!response.ok) throw new Error(`Kimi API request failed with status ${response.status}`);
    const payload = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
    const content = payload.choices?.[0]?.message?.content?.trim();
    if (!content) throw new Error("Kimi API returned an empty reply");
    return content;
  }
}

export function getChatProvider(): ChatReplyProvider {
  return getRuntimeEnv().CHAT_PROVIDER === "kimi" ? new KimiReplyAdapter() : new MockReplyAdapter();
}

export function getProviderLabel() {
  return getChatProvider().name === "kimi" ? "Kimi API" : "Mock 演示引擎";
}
