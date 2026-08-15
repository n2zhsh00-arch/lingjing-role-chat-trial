import { requireAdmin } from "../../../../lib/auth";
import { ensureDatabase, getDatabase, getRuntimeEnv } from "../../../../lib/database";
import { cleanText, routeError } from "../../../../lib/http";
import { encryptServerSecret } from "../../../../lib/server-secrets";

type SettingsRow = {
  provider: "mock" | "kimi";
  baseUrl: string;
  model: string;
  apiKeyCiphertext: string | null;
  apiKeyIv: string | null;
  updatedAt: string;
};

async function readSettings() {
  return getDatabase().prepare(
    `SELECT provider, base_url AS baseUrl, model,
      api_key_ciphertext AS apiKeyCiphertext, api_key_iv AS apiKeyIv, updated_at AS updatedAt
     FROM provider_settings WHERE id = 'default'`,
  ).first<SettingsRow>();
}

function validateKimiBaseUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "api.moonshot.cn" && /^\/v1\/?$/.test(url.pathname) && !url.search && !url.hash;
  } catch {
    return false;
  }
}

export async function GET(request: Request) {
  try {
    await ensureDatabase();
    await requireAdmin(request);
    const settings = await readSettings();
    return Response.json({
      provider: settings?.provider ?? "mock",
      baseUrl: settings?.baseUrl ?? "https://api.moonshot.cn/v1",
      model: settings?.model ?? "kimi-k2.6",
      hasApiKey: Boolean(settings?.apiKeyCiphertext || getRuntimeEnv().KIMI_API_KEY),
      updatedAt: settings?.updatedAt ?? null,
    });
  } catch (error) {
    return routeError(error);
  }
}

export async function POST(request: Request) {
  try {
    await ensureDatabase();
    await requireAdmin(request);
    const payload = await request.json() as Record<string, unknown>;
    const provider = payload.provider === "kimi" ? "kimi" : payload.provider === "mock" ? "mock" : "";
    const baseUrl = cleanText(payload.baseUrl, 240).replace(/\/$/, "");
    const model = cleanText(payload.model, 100);
    const apiKey = typeof payload.apiKey === "string" ? payload.apiKey.trim() : "";
    const clearApiKey = payload.clearApiKey === true;
    if (!provider || !model) return Response.json({ error: "请选择回复引擎并填写模型名称" }, { status: 400 });
    if (!validateKimiBaseUrl(baseUrl)) return Response.json({ error: "试用版仅允许 Kimi 官方 HTTPS 地址 https://api.moonshot.cn/v1" }, { status: 400 });
    if (apiKey.length > 500) return Response.json({ error: "API Key 格式不正确" }, { status: 400 });

    const existing = await readSettings();
    const configured = Boolean(apiKey || (!clearApiKey && existing?.apiKeyCiphertext) || getRuntimeEnv().KIMI_API_KEY);
    if (provider === "kimi" && !configured) return Response.json({ error: "启用 Kimi 前请先填写 API Key" }, { status: 400 });

    let ciphertext: string | null = clearApiKey ? null : existing?.apiKeyCiphertext ?? null;
    let iv: string | null = clearApiKey ? null : existing?.apiKeyIv ?? null;
    if (apiKey) {
      const encrypted = await encryptServerSecret(apiKey);
      ciphertext = encrypted.ciphertext;
      iv = encrypted.iv;
    }

    await getDatabase().prepare(
      `INSERT INTO provider_settings
       (id, provider, base_url, model, api_key_ciphertext, api_key_iv, updated_at)
       VALUES ('default', ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(id) DO UPDATE SET provider = excluded.provider, base_url = excluded.base_url,
         model = excluded.model, api_key_ciphertext = excluded.api_key_ciphertext,
         api_key_iv = excluded.api_key_iv, updated_at = CURRENT_TIMESTAMP`,
    ).bind(provider, baseUrl, model, ciphertext, iv).run();
    return Response.json({ provider, baseUrl, model, hasApiKey: Boolean(ciphertext || getRuntimeEnv().KIMI_API_KEY), message: "API 设置已安全保存并立即生效" });
  } catch (error) {
    return routeError(error);
  }
}
