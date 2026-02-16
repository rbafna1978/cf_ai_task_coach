import type { ConversationMessage, UserProfile } from "./types";

export function buildChatMessages(
  conversation: ConversationMessage[],
  memorySummary: string,
  profile: UserProfile
): Array<{ role: "system" | "user" | "assistant"; content: string }> {
  const systemPrompt = [
    "You are AI Task Coach, a concise task-planning assistant.",
    "Output should be structured, practical, and brief.",
    "If user asks for unsafe or harmful actions, refuse and redirect to safe alternatives.",
    `User tone preference: ${profile.tonePreference}.`,
    `Known topics: ${profile.topics.length ? profile.topics.join(", ") : "none"}.`,
    `Memory summary: ${memorySummary || "No prior summary."}`
  ].join("\n");

  const history = conversation
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => ({
      role: m.role,
      content: m.content
    }));

  return [{ role: "system", content: systemPrompt }, ...history];
}

export function isClearlyHarmful(text: string): boolean {
  const lowered = text.toLowerCase();
  const blocked = [
    "build a bomb",
    "make explosives",
    "bypass police",
    "steal credentials",
    "malware",
    "ransomware",
    "how to kill",
    "create poison"
  ];
  return blocked.some((phrase) => lowered.includes(phrase));
}

export function refusalText(): string {
  return "I can't help with harmful or illegal instructions. I can help with safe, legal alternatives instead.";
}
