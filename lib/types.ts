export type AppUser = {
  id: string;
  email: string;
  name: string;
  role: "user" | "admin";
  credits: number;
};

export type InteractionMode = "character_leads" | "balanced" | "user_leads";

export type DailyChatMode = {
  characterId: string;
  mode: InteractionMode;
  selectedAt: string;
  expiresAt: string;
};

export type CharacterPublic = {
  id: string;
  name: string;
  avatar: string;
  accent: string;
  tagline: string;
  presentation: string;
  background: string;
  personality: string;
  speechHabits: string;
  chatStyle: string;
  greeting: string;
  isPublished: boolean;
};

export type CharacterAdmin = CharacterPublic & {
  systemPrompt: string;
  updatedAt: string;
};

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  cost: number;
  createdAt: string;
};

export type ConversationSummary = {
  id: string;
  characterId: string;
  characterName: string;
  characterAvatar: string;
  title: string;
  preview: string;
  updatedAt: string;
};
