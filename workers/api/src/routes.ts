import type { ApiEnv, ErrorBody, WorkflowResult } from "./types";

function json(data: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: {
      "content-type": "application/json; charset=utf-8",
      ...(init.headers ?? {})
    }
  });
}

function allowOrigin(request: Request): string | null {
  const origin = request.headers.get("Origin");
  if (!origin) return null;

  const reqOrigin = new URL(request.url).origin;
  if (origin === reqOrigin) return origin;

  if (
    origin.startsWith("http://localhost:") ||
    origin.startsWith("http://127.0.0.1:") ||
    origin.startsWith("https://localhost:")
  ) {
    return origin;
  }

  return null;
}

function corsHeaders(request: Request): HeadersInit {
  const origin = allowOrigin(request);
  if (!origin) return {};
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-max-age": "86400"
  };
}

async function parseJson<T>(request: Request): Promise<T | null> {
  const contentType = request.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) return null;
  return (await request.json()) as T;
}

function error(status: number, message: string, headers: HeadersInit = {}): Response {
  const body: ErrorBody = { error: message };
  return json(body, { status, headers });
}

async function handleChat(request: Request, env: ApiEnv): Promise<Response> {
  const body = await parseJson<{ userId?: string; message?: string }>(request);
  if (!body?.userId || !body?.message) {
    return error(400, "Invalid body. Expected { userId, message }.", corsHeaders(request));
  }

  const id = env.MEMORY_AGENT.idFromName("memory-agent-global");
  const stub = env.MEMORY_AGENT.get(id);

  const upstream = await stub.fetch("https://memory/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      userId: body.userId,
      message: body.message
    })
  });

  const txt = await upstream.text();
  if (!upstream.ok) {
    return error(500, txt || "Memory agent failed.", corsHeaders(request));
  }

  return new Response(txt, {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      ...corsHeaders(request)
    }
  });
}

async function handleWorkflowStart(request: Request, env: ApiEnv): Promise<Response> {
  const body = await parseJson<{ userId?: string; goal?: string }>(request);
  if (!body?.userId || !body?.goal) {
    return error(400, "Invalid body. Expected { userId, goal }.", corsHeaders(request));
  }

  const instance = await env.PLAN_WORKFLOW.create({
    params: {
      userId: body.userId,
      goal: body.goal
    }
  });

  return json({ runId: instance.id }, { headers: corsHeaders(request) });
}

async function handleWorkflowStatus(request: Request, env: ApiEnv): Promise<Response> {
  const url = new URL(request.url);
  const runId = url.searchParams.get("id");
  if (!runId) {
    return error(400, "Missing query parameter: id", corsHeaders(request));
  }

  const instance = await env.PLAN_WORKFLOW.get(runId);
  const status = await instance.status();
  const payload: WorkflowResult = { status: status.status };

  if (status.status === "complete") {
    payload.result = await instance.output();
  } else if (status.status === "errored") {
    payload.result = { error: status.error ?? "Workflow errored." };
  }

  return json(payload, { headers: corsHeaders(request) });
}

export async function handleRequest(
  request: Request,
  env: ApiEnv,
  _ctx: ExecutionContext
): Promise<Response> {
  const url = new URL(request.url);

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  }

  try {
    if (request.method === "POST" && url.pathname === "/api/chat") {
      return handleChat(request, env);
    }

    if (request.method === "POST" && url.pathname === "/api/workflow/start") {
      return handleWorkflowStart(request, env);
    }

    if (request.method === "GET" && url.pathname === "/api/workflow/status") {
      return handleWorkflowStatus(request, env);
    }

    return error(404, "Not found", corsHeaders(request));
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected server error";
    return error(500, message, corsHeaders(request));
  }
}
