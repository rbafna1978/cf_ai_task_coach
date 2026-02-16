export type ChatRequest = {
  userId: string;
  message: string;
};

export type ChatResponse = {
  reply: string;
  memorySummary: string;
};

export type StartWorkflowRequest = {
  userId: string;
  goal: string;
};

export type StartWorkflowResponse = {
  runId: string;
};

export type WorkflowStatusResult = {
  status: "queued" | "running" | "complete" | "errored" | "terminated";
  result?: unknown;
};

const rawBase =
  import.meta.env.VITE_API_BASE ??
  (import.meta.env.DEV ? "http://localhost:8787" : "");
const API_BASE = rawBase.replace(/\/$/, "");

function endpoint(path: string): string {
  if (!API_BASE) return path;
  return `${API_BASE}${path}`;
}

async function callApi<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(endpoint(path), {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(init?.headers ?? {})
    }
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Request failed with status ${res.status}`);
  }

  return (await res.json()) as T;
}

export function postChat(body: ChatRequest): Promise<ChatResponse> {
  return callApi<ChatResponse>("/api/chat", {
    method: "POST",
    body: JSON.stringify(body)
  });
}

export function startWorkflow(body: StartWorkflowRequest): Promise<StartWorkflowResponse> {
  return callApi<StartWorkflowResponse>("/api/workflow/start", {
    method: "POST",
    body: JSON.stringify(body)
  });
}

export function getWorkflowStatus(runId: string): Promise<WorkflowStatusResult> {
  return callApi<WorkflowStatusResult>(`/api/workflow/status?id=${encodeURIComponent(runId)}`);
}
