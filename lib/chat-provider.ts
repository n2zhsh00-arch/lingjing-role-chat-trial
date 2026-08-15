import { getDatabase, getRuntimeEnv } from "./database";
import { decryptServerSecret } from "./server-secrets";
import type { InteractionMode } from "./types";

export type ProviderMessage = { role: "user" | "assistant"; content: string };
export type ProviderCharacter = {
  id: string;
  name: string;
  personality: string;
  speechHabits: string;
  chatStyle: string;
  systemPrompt: string;
  interactionMode: InteractionMode;
};

export type ProviderReply = {
  content: string;
  inputTokens: number;
  outputTokens: number;
  model: string;
};

const modeInstructions: Record<InteractionMode, string> = {
  character_leads: "今天由角色更主动地表达。每次回复约180至320个汉字，分成2至3个自然段；角色可以分享自己的见闻、感受或正在做的事，给用户轻松倾听和简短回应的空间。不要写成独白演讲，结尾只留一个容易接住的小问题。",
  balanced: "今天保持自然的来回互动。每次回复约80至160个汉字，可以打趣、回应和追问，角色与用户的表达份量大致均衡。",
  user_leads: "今天以倾听用户为主。每次回复约35至90个汉字，先接住用户刚才的具体内容，再用一句短问题或安静陪伴鼓励用户继续；不要抢话，不要长篇讲角色自己的经历。",
};

export interface ChatReplyProvider {
  readonly name: "mock" | "kimi";
  reply(character: ProviderCharacter, messages: ProviderMessage[]): Promise<ProviderReply>;
}

function estimateTokens(value: string) {
  return Math.max(1, Math.ceil(new TextEncoder().encode(value).byteLength / 3));
}

class MockReplyAdapter implements ChatReplyProvider {
  readonly name = "mock" as const;

  private async content(character: ProviderCharacter, messages: ProviderMessage[]) {
    const userMessages = messages.filter((message) => message.role === "user");
    const latest = userMessages.at(-1)?.content.trim() ?? "";
    const earlier = userMessages.at(-2)?.content.trim();
    const topic = latest.length > 34 ? `${latest.slice(0, 32)}……` : latest;

    if (character.interactionMode === "character_leads") {
      if (character.id === "char_shenyan") return `沈砚给自己也添了半杯茶，没有立刻把话题推回给你。\n\n“我今天在窗边坐了很久。雨停以后，街上的人都走得很快，好像慢一步就会被什么追上。后来我才发现，真正让我在意的不是匆忙，是每个人经过门口时都下意识往亮着灯的地方看一眼。”\n\n他停了停，笑意很淡：“所以你不用急着想该说什么。陪我坐一会儿也算。你今天路过哪一盏灯时，想过停下来？”`;
      if (character.id === "char_xielinchuan") return `谢临川这回倒没催你开口。他把那盏旧灯搁上栏杆，像是终于找到一个肯听的人。\n\n“今日府里来了三拨人，人人都说为了我好，算盘珠子却快崩到我脸上了。我忍到第三拨，索性把议事厅的门拆去修了——门都没了，他们总不能再说‘关起门来谈’。”\n\n他忍着笑看你：“这事先不许教训我。你只说，拆得痛不痛快？”`;
      return `林见鹿把相机放到桌上，主动翻给你看今天留下的照片：清晨的空站台、被风吹翻的路牌，还有一只固执守着纸箱的橘猫。\n\n“我原本赶着去拍日出，结果为了把纸箱挪到屋檐下，错过了最好看的十分钟。奇怪的是，回来看照片，我最喜欢的反而是那张歪掉的路牌。”\n\n她把相机推给你：“今天先听我讲也行。你猜那块路牌最后指向了哪里？”`;
    }

    if (character.interactionMode === "user_leads") {
      if (character.id === "char_shenyan") return /累|难过|烦|压力|睡不着/.test(latest)
        ? `“听到了。”沈砚没有追着分析，只把声音放轻，“你慢慢说，今天最压着你的那一刻是什么时候？”`
        : `沈砚点了点头：“我在听。你想从‘${topic || "今天"}’的哪一段继续？”`;
      if (character.id === "char_xielinchuan") return `谢临川收起玩笑：“行，今日不抢你的话。‘${topic || "这件事"}’——接着说，我听着。”`;
      return `林见鹿把相机扣在桌上：“今天不拍，先听你说。关于‘${topic || "今天"}’，你最想让我记住哪一段？”`;
    }

    if (character.id === "char_shenyan") {
      if (/累|难过|烦|压力|睡不着/.test(latest)) return `沈砚没有急着追问，只把茶杯往你手边推近了一点。\n\n“先别急着把自己说服。你提到‘${topic}’，此刻最难熬的是事情本身，还是你一直得装作没事？我们可以先挑最沉的那一小块说，不必一次讲完。”`;
      return `沈砚看了你片刻，像是在确认你真正想说的那一层。\n\n“我记下了。关于‘${topic || "这件事"}’，你希望我先听你说完，还是陪你一起理清下一步？两种都可以，今晚不用急着给出一个正确答案。”`;
    }
    if (character.id === "char_xielinchuan") {
      if (/走|离开|再见|不理/.test(latest)) return `谢临川指尖一顿，偏偏还笑得若无其事。\n\n“要走可以，先把话说清楚。你方才那句‘${topic}’，本少主可没打算装作没听见。真有哪里惹了你，指出来便是，我又不是输不起。”`;
      return `谢临川挑了挑眉，把原本要递给你的东西又收回半寸。\n\n“‘${topic || "没话说"}’？行。你再哄我一句，我就勉强当真。”他故意停了一会儿，到底还是把东西放到你面前，“不过你既然问了，我今日过得不算坏。现在轮到你了。”`;
    }
    if (/旅行|去哪|拍照|海|山/.test(latest)) return `林见鹿眼睛一下亮了，翻出相机里的两张照片给你看。\n\n“那就二选一：去看天亮前的海，或者坐最慢的那班车进山。你选路线，我负责记住今天。先说好，迷路算隐藏行程，不许临时反悔。”`;
    return `林见鹿把你的话在嘴里轻轻重复了一遍，笑意认真了些。\n\n“‘${topic || "就坐一会儿"}’，听起来值得留一张底片。${earlier ? "而且和你刚才说的那件事，好像能接上。" : "你愿意再多告诉我一点吗？"}不用组织得太漂亮，真实一点反而更好记。”`;
  }

  async reply(character: ProviderCharacter, messages: ProviderMessage[]): Promise<ProviderReply> {
    const content = await this.content(character, messages);
    const prompt = `${character.systemPrompt}\n${messages.map((message) => message.content).join("\n")}`;
    return { content, inputTokens: estimateTokens(prompt), outputTokens: estimateTokens(content), model: "mock-rules-v1" };
  }
}

class KimiReplyAdapter implements ChatReplyProvider {
  readonly name = "kimi" as const;

  constructor(
    private readonly apiKey: string,
    private readonly baseUrl: string,
    private readonly model: string,
  ) {}

  async reply(character: ProviderCharacter, messages: ProviderMessage[]) {
    const systemMessage = `${character.systemPrompt}\n\n【今日相处方式】${modeInstructions[character.interactionMode]}`;
    const response = await fetch(`${this.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${this.apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: this.model,
        messages: [{ role: "system", content: systemMessage }, ...messages],
        temperature: 0.9,
        max_tokens: character.interactionMode === "character_leads" ? 650 : character.interactionMode === "balanced" ? 420 : 220,
      }),
    });
    if (!response.ok) throw new Error(`Kimi API request failed with status ${response.status}`);
    const payload = await response.json() as {
      choices?: Array<{ message?: { content?: string } }>;
      model?: string;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const content = payload.choices?.[0]?.message?.content?.trim();
    if (!content) throw new Error("Kimi API returned an empty reply");
    const inputFallback = estimateTokens(`${systemMessage}\n${messages.map((message) => message.content).join("\n")}`);
    return {
      content,
      inputTokens: payload.usage?.prompt_tokens ?? inputFallback,
      outputTokens: payload.usage?.completion_tokens ?? estimateTokens(content),
      model: payload.model ?? this.model,
    };
  }
}

type ProviderSettingsRow = {
  provider: string;
  baseUrl: string;
  model: string;
  apiKeyCiphertext: string | null;
  apiKeyIv: string | null;
};

export async function getChatProvider(): Promise<ChatReplyProvider> {
  const runtime = getRuntimeEnv();
  const settings = await getDatabase().prepare(
    `SELECT provider, base_url AS baseUrl, model,
      api_key_ciphertext AS apiKeyCiphertext, api_key_iv AS apiKeyIv
     FROM provider_settings WHERE id = 'default'`,
  ).first<ProviderSettingsRow>();
  const provider = settings?.provider ?? runtime.CHAT_PROVIDER ?? "mock";
  if (provider !== "kimi") return new MockReplyAdapter();
  const apiKey = settings?.apiKeyCiphertext && settings.apiKeyIv
    ? await decryptServerSecret(settings.apiKeyCiphertext, settings.apiKeyIv)
    : runtime.KIMI_API_KEY?.trim();
  if (!apiKey) throw new Error("Kimi API key is not configured on the server");
  return new KimiReplyAdapter(
    apiKey,
    settings?.baseUrl || runtime.KIMI_BASE_URL || "https://api.moonshot.cn/v1",
    settings?.model || runtime.KIMI_MODEL || "kimi-k2.6",
  );
}

export async function getProviderLabel() {
  try {
    return (await getChatProvider()).name === "kimi" ? "Kimi API" : "Mock 演示引擎";
  } catch {
    return "Kimi API（待配置）";
  }
}
