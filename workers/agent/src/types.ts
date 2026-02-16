export type Role = "user" | "assistant" | "system";

export interface ConversationMessage {
  role: Role;
  content: string;
  ts: number;
}

export interface UserProfile {
  tonePreference: string;
  topics: string[];
}

export interface MemoryRecord {
  conversation: ConversationMessage[];
  profile: UserProfile;
  lastSummary: string;
}

export interface AgentEnv {
  AI: {
    run(model: string, input: unknown): Promise<{ response?: string }>;
  };
}
