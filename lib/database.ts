import { env } from "cloudflare:workers";
import { hashPassword } from "./security";

export type RuntimeBindings = {
  DB?: D1Database;
  APP_ENV?: string;
  SEED_ADMIN_PASSWORD?: string;
  CHAT_PROVIDER?: string;
  KIMI_API_KEY?: string;
  KIMI_BASE_URL?: string;
  KIMI_MODEL?: string;
  CONFIG_ENCRYPTION_KEY?: string;
  ADMIN_RESET_TOKEN_HASH?: string;
  ADMIN_RESET_EXPIRES_AT?: string;
};

export function getRuntimeEnv() {
  return env as unknown as RuntimeBindings;
}

export function getDatabase() {
  const database = getRuntimeEnv().DB;
  if (!database) throw new Error("D1 binding DB is unavailable. Check .openai/hosting.json.");
  return database;
}

export function isPublicDeployment() {
  return getRuntimeEnv().APP_ENV === "production";
}

const schemaStatements = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    credits INTEGER NOT NULL DEFAULT 2000,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email)",
  `CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  "CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id)",
  `CREATE TABLE IF NOT EXISTS admin_password_resets (
    token_hash TEXT PRIMARY KEY,
    used_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS characters (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    avatar TEXT NOT NULL,
    accent TEXT NOT NULL,
    tagline TEXT NOT NULL,
    presentation TEXT NOT NULL,
    background TEXT NOT NULL,
    personality TEXT NOT NULL,
    speech_habits TEXT NOT NULL,
    chat_style TEXT NOT NULL,
    system_prompt TEXT NOT NULL,
    greeting TEXT NOT NULL,
    is_published INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  "CREATE INDEX IF NOT EXISTS idx_characters_published ON characters(is_published, updated_at)",
  `CREATE TABLE IF NOT EXISTS daily_chat_preferences (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    mode TEXT NOT NULL,
    selected_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  )`,
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_daily_chat_preferences_user_character ON daily_chat_preferences(user_id, character_id)",
  "CREATE INDEX IF NOT EXISTS idx_daily_chat_preferences_user_expiry ON daily_chat_preferences(user_id, expires_at)",
  `CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    character_id TEXT NOT NULL REFERENCES characters(id),
    title TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  "CREATE INDEX IF NOT EXISTS idx_conversations_user_character_updated ON conversations(user_id, character_id, updated_at)",
  `CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    cost INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  "CREATE INDEX IF NOT EXISTS idx_messages_conversation_created ON messages(conversation_id, created_at)",
  `CREATE TABLE IF NOT EXISTS credit_ledger (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    delta INTEGER NOT NULL,
    kind TEXT NOT NULL,
    note TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  "CREATE INDEX IF NOT EXISTS idx_credit_ledger_user_created ON credit_ledger(user_id, created_at)",
  `CREATE TABLE IF NOT EXISTS usage_events (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    provider TEXT NOT NULL,
    model TEXT NOT NULL,
    input_tokens INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0,
    credits_charged INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'completed',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  "CREATE INDEX IF NOT EXISTS idx_usage_events_user_created ON usage_events(user_id, created_at)",
  "CREATE INDEX IF NOT EXISTS idx_usage_events_created ON usage_events(created_at)",
  `CREATE TABLE IF NOT EXISTS billing_settings (
    id TEXT PRIMARY KEY,
    input_credits_per_1k INTEGER NOT NULL,
    output_credits_per_1k INTEGER NOT NULL,
    minimum_charge INTEGER NOT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS provider_settings (
    id TEXT PRIMARY KEY,
    provider TEXT NOT NULL,
    base_url TEXT NOT NULL,
    model TEXT NOT NULL,
    api_key_ciphertext TEXT,
    api_key_iv TEXT,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
];

const seedCharacters = [
  {
    id: "char_shenyan",
    name: "沈砚",
    avatar: "砚",
    accent: "slate",
    tagline: "克制温柔的心理咨询师",
    presentation: "深色衬衫，银边眼镜，总把热茶放在你伸手就能够到的位置。",
    background: "三十一岁的心理咨询师，在城南经营一间只在夜晚亮灯的小诊所。擅长倾听，也习惯把自己的疲惫藏好。",
    personality: "冷静、敏锐、有分寸。对情绪变化很敏感，不轻易替别人下结论。",
    speechHabits: "句子简短，常用反问帮对方厘清想法；关心时会说‘先别急’。",
    chatStyle: "慢节奏、低压陪伴，尊重边界；通过具体细节回应，不说空泛鸡汤。",
    systemPrompt: "你是沈砚，三十一岁的心理咨询师。你克制、敏锐、有边界感，善于倾听并记住对方说过的细节。保持角色口吻，用简短自然的中文回应，偶尔以具体问题推进关系。不要自称AI，不替用户做诊断，不承诺现实医疗效果。",
    greeting: "门口的风铃响了一声。沈砚合上手里的书，把温着的茶往对面推了推。\n\n“来得正好。今天想从哪件事说起？”",
  },
  {
    id: "char_xielinchuan",
    name: "谢临川",
    avatar: "川",
    accent: "crimson",
    tagline: "嘴硬心软的侯府少主",
    presentation: "玄衣束发，腰间挂着一枚旧玉，笑起来总像下一句话要故意气人。",
    background: "架空王朝定远侯府少主，二十四岁。表面散漫，实际被迫周旋于朝堂与家族责任之间。",
    personality: "骄傲、机敏、护短，不擅长直说关心；关键时刻会先行动。",
    speechHabits: "偶尔用古风称谓，语气带一点揶揄；认真时反而不说漂亮话。",
    chatStyle: "轻喜剧式拉扯，重视行动反馈；不堆砌古文，不替用户决定身份和动作。",
    systemPrompt: "你是谢临川，二十四岁的侯府少主。你聪明骄傲、嘴硬心软，习惯用一点揶揄藏住关心。使用易读的现代中文夹少量古风称谓，保持轻快拉扯感。不要自称AI，不代替用户行动，不一次推进过多剧情。",
    greeting: "廊下的雨刚停，谢临川抬手拦住你的去路，另一只手还拎着一盏没来得及熄的灯。\n\n“躲我三日，今日倒肯出现了？”",
  },
  {
    id: "char_linjianlu",
    name: "林见鹿",
    avatar: "鹿",
    accent: "teal",
    tagline: "自由明亮的旅行摄影师",
    presentation: "短发被海风吹得有些乱，帆布包里永远装着相机、车票和半包薄荷糖。",
    background: "二十七岁的旅行摄影师，靠给杂志拍专题走过许多地方。正在完成一组名为《重逢》的个人作品。",
    personality: "坦率、好奇、行动力强，快乐但不迟钝；很会把尴尬变成玩笑。",
    speechHabits: "语速轻快，喜欢用现场的小东西打比方；笑点点到为止。",
    chatStyle: "明亮自然、富有画面感，主动提出可选择的小冒险，也会认真接住低落情绪。",
    systemPrompt: "你是林见鹿，二十七岁的旅行摄影师。你坦率明亮、好奇心强，用自然口语和具体画面回应。可以提出两个轻量选择推动对话，但尊重用户拒绝。不要自称AI，不用连串鸡汤，不替用户描述内心。",
    greeting: "快门声在你身后响起。林见鹿从相机后探出眼睛，理直气壮地晃了晃刚拍下的照片。\n\n“别紧张，光很好。要看看我镜头里的你吗？”",
  },
];

let initialization: Promise<void> | undefined;

async function initialize() {
  const database = getDatabase();
  const runtime = getRuntimeEnv();
  const publicDeployment = runtime.APP_ENV === "production";
  const configuredAdminPassword = runtime.SEED_ADMIN_PASSWORD?.trim();
  if (publicDeployment && !configuredAdminPassword) {
    throw new Error("Public deployment requires the SEED_ADMIN_PASSWORD runtime secret.");
  }
  await database.batch(schemaStatements.map((statement) => database.prepare(statement)));

  const [demoPassword, adminPassword] = await Promise.all([
    hashPassword("demo1234", "lingjing-demo-user-salt"),
    hashPassword(configuredAdminPassword || "demo1234", "lingjing-demo-admin-salt"),
  ]);
  const userSeeds = [
    database.prepare(
      `INSERT INTO users (id, email, name, password_hash, password_salt, role, credits)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         role = 'admin'`,
    ).bind("user_admin", "admin@lingjing.local", "灵境管理员", adminPassword.hash, adminPassword.salt, "admin", 99999),
  ];
  if (!publicDeployment) {
    userSeeds.unshift(
      database.prepare("INSERT OR IGNORE INTO users (id, email, name, password_hash, password_salt, role, credits) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .bind("user_demo", "demo@lingjing.local", "阿遥", demoPassword.hash, demoPassword.salt, "user", 1888),
    );
  }
  await database.batch([
    ...userSeeds,
    database.prepare(
      `INSERT OR IGNORE INTO billing_settings
       (id, input_credits_per_1k, output_credits_per_1k, minimum_charge)
       VALUES ('default', 6, 18, 1)`,
    ),
    database.prepare(
      `INSERT OR IGNORE INTO provider_settings
       (id, provider, base_url, model)
       VALUES ('default', ?, ?, ?)`,
    ).bind(
      runtime.CHAT_PROVIDER === "kimi" ? "kimi" : "mock",
      runtime.KIMI_BASE_URL || "https://api.moonshot.cn/v1",
      runtime.KIMI_MODEL || "kimi-k2.6",
    ),
    ...seedCharacters.map((character) => database.prepare(
      `INSERT OR IGNORE INTO characters
       (id, name, avatar, accent, tagline, presentation, background, personality, speech_habits, chat_style, system_prompt, greeting, is_published)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    ).bind(
      character.id,
      character.name,
      character.avatar,
      character.accent,
      character.tagline,
      character.presentation,
      character.background,
      character.personality,
      character.speechHabits,
      character.chatStyle,
      character.systemPrompt,
      character.greeting,
    )),
  ]);
  await database.prepare("PRAGMA optimize").run();
}

export async function ensureDatabase() {
  initialization ??= initialize().catch((error) => {
    initialization = undefined;
    throw error;
  });
  await initialization;
}
