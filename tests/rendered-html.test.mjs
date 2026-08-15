import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function render(pathname = "/") {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}-${pathname}`);
  const { default: worker } = await import(workerUrl.href);
  return worker.fetch(
    new Request(`http://localhost${pathname}`, { headers: { accept: "text/html", host: "localhost" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("server-renders the customer entry with product metadata", async () => {
  const response = await render("/");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<title>灵境 · 角色对话试用版<\/title>/);
  assert.match(html, /正在打开灵境/);
  assert.match(html, /\/og\.png/);
  assert.doesNotMatch(html, /codex-preview|Your site is taking shape|SkeletonPreview/);
});

test("server-renders a distinct admin entry", async () => {
  const response = await render("/admin");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<title>角色管理 · 灵境后台<\/title>/);
  assert.match(html, /正在进入管理后台/);
});

test("server-renders the one-time highest-admin setup entry", async () => {
  const response = await render("/admin/setup");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<title>创建最高管理员 · 灵境<\/title>/);
  assert.match(html, /一次性所有者入口/);
});

test("keeps provider secrets server-side and preserves both adapters", async () => {
  const [provider, customer, chatModeRoute] = await Promise.all([
    readFile(new URL("../lib/chat-provider.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/components/CustomerApp.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/api/chat-mode/route.ts", import.meta.url), "utf8"),
  ]);
  assert.match(provider, /class MockReplyAdapter/);
  assert.match(provider, /class KimiReplyAdapter/);
  assert.match(provider, /KIMI_API_KEY/);
  assert.doesNotMatch(customer, /KIMI_API_KEY|api\.moonshot\.cn/);
  assert.match(customer, /听 TA 说说/);
  assert.match(customer, /自然互动/);
  assert.match(customer, /听我说说/);
  assert.match(chatModeRoute, /24 \* 60 \* 60 \* 1000/);
  assert.match(chatModeRoute, /今天的相处方式已经选好/);
});

test("android shell connects to the same configurable web service", async () => {
  const [activity, manifest, androidBuild] = await Promise.all([
    readFile(new URL("../android/app/src/main/java/com/lingjing/trial/MainActivity.java", import.meta.url), "utf8"),
    readFile(new URL("../android/app/src/main/AndroidManifest.xml", import.meta.url), "utf8"),
    readFile(new URL("../android/app/build.gradle.kts", import.meta.url), "utf8"),
  ]);
  assert.match(activity, /preferences\.edit\(\)\.putString\(SERVER_URL/);
  assert.match(activity, /webView\.loadUrl\(activeServerUrl \+ "\/"\)/);
  assert.match(activity, /刷新角色与对话数据/);
  assert.match(manifest, /android\.permission\.INTERNET/);
  assert.match(androidBuild, /LINGJING_SERVER_URL/);
  assert.match(androidBuild, /https:\/\/lingjing-role-chat\.n2zhsh00\.chatgpt\.site/);
  assert.doesNotMatch(activity, /KIMI_API_KEY|api\.moonshot\.cn/);
});

test("public deployment requires a private admin seed and hides demo shortcuts", async () => {
  const [database, bootstrap, customer, admin, security] = await Promise.all([
    readFile(new URL("../lib/database.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/bootstrap/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/components/CustomerApp.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/components/AdminApp.tsx", import.meta.url), "utf8"),
    readFile(new URL("../lib/security.ts", import.meta.url), "utf8"),
  ]);
  assert.match(database, /APP_ENV === "production"/);
  assert.match(database, /SEED_ADMIN_PASSWORD runtime secret/);
  assert.match(database, /if \(!publicDeployment\)/);
  assert.doesNotMatch(database, /password_hash = excluded\.password_hash/);
  assert.match(bootstrap, /demoAccountsEnabled: !isPublicDeployment\(\)/);
  assert.match(customer, /data\.demoAccountsEnabled/);
  assert.match(admin, /setDemoAccountsEnabled/);
  assert.match(security, /derivePasswordHash\(password, salt, 100_000\)/);
  assert.match(security, /\[100_000, 120_000\]/);
});

test("admin can revoke every active admin session server-side", async () => {
  const route = await readFile(new URL("../app/api/admin/sessions/route.ts", import.meta.url), "utf8");
  assert.match(route, /export async function DELETE/);
  assert.match(route, /requireAdmin\(request\)/);
  assert.match(route, /DELETE FROM sessions WHERE user_id = \?/);
  assert.match(route, /bind\(admin\.id\)/);
  assert.match(route, /clearAuthCookie\(request\)/);
});

test("password reset uses a hashed, expiring, one-time token without browser persistence", async () => {
  const [route, component, database] = await Promise.all([
    readFile(new URL("../app/api/admin/password-reset/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/components/PasswordResetApp.tsx", import.meta.url), "utf8"),
    readFile(new URL("../lib/database.ts", import.meta.url), "utf8"),
  ]);
  assert.match(route, /ADMIN_RESET_TOKEN_HASH/);
  assert.match(route, /ADMIN_RESET_EXPIRES_AT/);
  assert.match(route, /sha256Base64Url\(token\)/);
  assert.match(route, /admin_password_resets/);
  assert.match(route, /DELETE FROM sessions WHERE user_id IN/);
  assert.match(route, /UPDATE users SET role = 'user'/);
  assert.match(route, /email = \?, name = \?, password_hash = \?/);
  assert.match(component, /window\.location\.hash/);
  assert.match(component, /window\.history\.replaceState/);
  assert.doesNotMatch(component, /localStorage|sessionStorage/);
  assert.match(database, /CREATE TABLE IF NOT EXISTS admin_password_resets/);
});

test("operations backend manages users, metered billing, and encrypted provider settings", async () => {
  const [usersRoute, usageRoute, providerRoute, secretModule, provider, chatRoute, adminPanels, database] = await Promise.all([
    readFile(new URL("../app/api/admin/users/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/admin/usage/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/admin/provider-settings/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/server-secrets.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/chat-provider.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/chat/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/components/AdminPanels.tsx", import.meta.url), "utf8"),
    readFile(new URL("../lib/database.ts", import.meta.url), "utf8"),
  ]);
  assert.match(usersRoute, /requireAdmin\(request\)/);
  assert.match(usersRoute, /hashPassword\(password\)/);
  assert.match(usersRoute, /DELETE FROM sessions WHERE user_id = \?/);
  assert.match(usersRoute, /admin_adjustment/);
  assert.match(usageRoute, /input_credits_per_1k/);
  assert.match(usageRoute, /recentEvents/);
  assert.match(secretModule, /AES-GCM/);
  assert.match(secretModule, /CONFIG_ENCRYPTION_KEY/);
  assert.match(providerRoute, /encryptServerSecret\(apiKey\)/);
  assert.match(providerRoute, /hasApiKey/);
  assert.doesNotMatch(adminPanels, /api_key_ciphertext|CONFIG_ENCRYPTION_KEY|KIMI_API_KEY/);
  assert.match(provider, /prompt_tokens/);
  assert.match(provider, /completion_tokens/);
  assert.match(chatRoute, /INSERT INTO usage_events/);
  assert.match(database, /CREATE TABLE IF NOT EXISTS usage_events/);
  assert.match(database, /CREATE TABLE IF NOT EXISTS provider_settings/);
});
