import type { AgentEnv, ConversationMessage, MemoryRecord } from "./types";

function keyFor(userId: string): string {
  return `user:${userId}`;
}

export function createDefaultMemory(): MemoryRecord {
  return {
    conversation: [],
    profile: {
      tonePreference: "concise",
      topics: []
    },
    lastSummary: ""
  };
}

export async function loadMemory(
  storage: DurableObjectStorage,
  userId: string
): Promise<MemoryRecord | null> {
  return (await storage.get<MemoryRecord>(keyFor(userId))) ?? null;
}

export async function saveMemory(
  storage: DurableObjectStorage,
  userId: string,
  memory: MemoryRecord
): Promise<void> {
  await storage.put(keyFor(userId), memory);
}

export function trimConversation(
  conversation: ConversationMessage[],
  maxTurns: number
): ConversationMessage[] {
  const maxMessages = Math.max(2, maxTurns * 2);
  if (conversation.length <= maxMessages) return conversation;
  return conversation.slice(conversation.length - maxMessages);
}

export async function summarizeIfNeeded(
  env: AgentEnv,
  conversation: ConversationMessage[],
  existingSummary: string
): Promise<string> {
  if (conversation.length < 6 || conversation.length % 6 !== 0) {
    return existingSummary;
  }

  const snippet = trimConversation(conversation, 10)
    .map((m) => `${m.role}: ${m.content}`)
    .join("\n");

  const prompt = [
    "Summarize this chat memory in <= 80 words.",
    "Capture user goals, constraints, and preferences.",
    "Be factual and compact.",
    snippet
  ].join("\n\n");

  const result = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
    messages: [
      { role: "system", content: "You write concise memory summaries." },
      { role: "user", content: prompt }
    ],
    temperature: 0.2,
    max_tokens: 180
  });

  return result.response?.trim() || existingSummary;
}
