import { DurableObject } from "cloudflare:workers";
import { buildChatMessages, isClearlyHarmful, refusalText } from "./prompts";
import {
  createDefaultMemory,
  loadMemory,
  saveMemory,
  summarizeIfNeeded,
  trimConversation
} from "./storage";
import type { AgentEnv, ConversationMessage, MemoryRecord } from "./types";

export class MemoryAgentDO extends DurableObject<AgentEnv> {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    try {
      if (request.method === "POST" && url.pathname === "/chat") {
        return await this.handleChatRequest(request);
      }

      if (request.method === "POST" && url.pathname === "/save_workflow") {
        return await this.handleSaveWorkflow(request);
      }

      if (request.method === "GET" && url.pathname === "/get_memory") {
        return await this.handleGetMemory(url);
      }

      return this.json({ error: "Not found" }, 404);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unexpected error";
      return this.json({ error: message }, 500);
    }
  }

  private async handleChatRequest(request: Request): Promise<Response> {
    const body = (await request.json()) as { userId?: string; message?: string };
    if (!body?.userId || !body?.message) {
      return this.json({ error: "Expected { userId, message }" }, 400);
    }

    const userId = body.userId.trim();
    const userMessage = body.message.trim();
    if (!userId || !userMessage) {
      return this.json({ error: "userId and message must be non-empty" }, 400);
    }

    const now = Date.now();
    const memory = (await loadMemory(this.ctx.storage, userId)) ?? createDefaultMemory();

    memory.conversation.push({ role: "user", content: userMessage, ts: now });

    let reply: string;
    if (isClearlyHarmful(userMessage)) {
      reply = refusalText();
    } else {
      const recent = trimConversation(memory.conversation, 12);
      const messages = buildChatMessages(recent, memory.lastSummary, memory.profile);
      const aiResult = await this.env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
        messages,
        temperature: 0.3,
        max_tokens: 500
      });
      reply = aiResult.response?.trim() || "I could not generate a response right now.";
    }

    memory.conversation.push({ role: "assistant", content: reply, ts: Date.now() });
    memory.lastSummary = await summarizeIfNeeded(this.env, memory.conversation, memory.lastSummary);

    await saveMemory(this.ctx.storage, userId, memory);

    return this.json({ reply, memorySummary: memory.lastSummary });
  }

  private async handleSaveWorkflow(request: Request): Promise<Response> {
    const body = (await request.json()) as { userId?: string; result?: string; runId?: string };
    if (!body?.userId || !body?.result) {
      return this.json({ error: "Expected { userId, result }" }, 400);
    }

    const userId = body.userId.trim();
    const memory = (await loadMemory(this.ctx.storage, userId)) ?? createDefaultMemory();

    const note: ConversationMessage = {
      role: "system",
      content: `Workflow${body.runId ? ` ${body.runId}` : ""} final plan saved:\n${body.result}`,
      ts: Date.now()
    };

    memory.conversation.push(note);
    memory.lastSummary = await summarizeIfNeeded(this.env, memory.conversation, memory.lastSummary);

    await saveMemory(this.ctx.storage, userId, memory);

    return this.json({ ok: true });
  }

  private async handleGetMemory(url: URL): Promise<Response> {
    const userId = (url.searchParams.get("userId") || "").trim();
    if (!userId) return this.json({ error: "Missing userId query parameter" }, 400);

    const memory = (await loadMemory(this.ctx.storage, userId)) ?? createDefaultMemory();
    const redactedConversation = memory.conversation.slice(-12).map((m) => ({
      role: m.role,
      ts: m.ts,
      content: m.content.length > 200 ? `${m.content.slice(0, 200)}...` : m.content
    }));

    const payload: MemoryRecord = {
      conversation: redactedConversation,
      profile: memory.profile,
      lastSummary: memory.lastSummary
    };

    return this.json(payload);
  }

  private json(data: unknown, status = 200): Response {
    return new Response(JSON.stringify(data), {
      status,
      headers: {
        "content-type": "application/json; charset=utf-8"
      }
    });
  }
}
