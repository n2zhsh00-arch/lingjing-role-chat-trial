import { ensureDatabase, getDatabase } from "./database";
import { hashPassword, newId, randomToken, verifyPassword } from "./security";
import type { AppUser } from "./types";

const COOKIE_NAME = "lingjing_session";
const SESSION_DAYS = 14;

type UserRow = AppUser & { passwordHash: string; passwordSalt: string };

function parseCookies(request: Request) {
  const result = new Map<string, string>();
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    result.set(part.slice(0, separator).trim(), decodeURIComponent(part.slice(separator + 1).trim()));
  }
  return result;
}

export function authCookie(token: string, request: Request, maxAge = SESSION_DAYS * 86400) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export function clearAuthCookie(request: Request) {
  return authCookie("", request, 0);
}

export async function getCurrentUser(request: Request): Promise<AppUser | null> {
  await ensureDatabase();
  const token = parseCookies(request).get(COOKIE_NAME);
  if (!token) return null;
  const row = await getDatabase().prepare(
    `SELECT u.id, u.email, u.name, u.role, u.credits
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token = ? AND s.expires_at > CURRENT_TIMESTAMP`,
  ).bind(token).first<AppUser>();
  return row ?? null;
}

export async function createSession(userId: string) {
  await ensureDatabase();
  const token = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000).toISOString();
  const database = getDatabase();
  await database.batch([
    database.prepare("DELETE FROM sessions WHERE expires_at <= CURRENT_TIMESTAMP"),
    database.prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)").bind(token, userId, expiresAt),
  ]);
  return token;
}

export async function destroySession(request: Request) {
  await ensureDatabase();
  const token = parseCookies(request).get(COOKIE_NAME);
  if (token) await getDatabase().prepare("DELETE FROM sessions WHERE token = ?").bind(token).run();
}

export async function authenticate(email: string, password: string) {
  await ensureDatabase();
  const row = await getDatabase().prepare(
    `SELECT id, email, name, role, credits,
      password_hash AS passwordHash, password_salt AS passwordSalt
     FROM users WHERE email = ?`,
  ).bind(email.trim().toLowerCase()).first<UserRow>();
  if (!row || !(await verifyPassword(password, row.passwordSalt, row.passwordHash))) return null;
  return { id: row.id, email: row.email, name: row.name, role: row.role, credits: row.credits };
}

export async function registerUser(name: string, email: string, password: string) {
  await ensureDatabase();
  const database = getDatabase();
  const normalizedEmail = email.trim().toLowerCase();
  const exists = await database.prepare("SELECT id FROM users WHERE email = ?").bind(normalizedEmail).first();
  if (exists) throw new Error("这个邮箱已经注册过了");
  const id = newId("user");
  const passwordRecord = await hashPassword(password);
  await database.prepare(
    "INSERT INTO users (id, email, name, password_hash, password_salt, role, credits) VALUES (?, ?, ?, ?, ?, 'user', 2000)",
  ).bind(id, normalizedEmail, name.trim(), passwordRecord.hash, passwordRecord.salt).run();
  return { id, email: normalizedEmail, name: name.trim(), role: "user" as const, credits: 2000 };
}

export async function requireUser(request: Request) {
  const user = await getCurrentUser(request);
  if (!user) throw new Response(JSON.stringify({ error: "请先登录" }), { status: 401, headers: { "content-type": "application/json" } });
  return user;
}

export async function requireAdmin(request: Request) {
  const user = await requireUser(request);
  if (user.role !== "admin") throw new Response(JSON.stringify({ error: "需要管理员权限" }), { status: 403, headers: { "content-type": "application/json" } });
  return user;
}
