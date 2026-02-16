export type WorkflowStatus = "queued" | "running" | "complete" | "errored" | "terminated";

export interface WorkflowHandle {
  id: string;
  status(): Promise<{ status: WorkflowStatus; error?: string }>;
  output(): Promise<unknown>;
}

export interface WorkflowBinding {
  create(input: { id?: string; params: { userId: string; goal: string } }): Promise<WorkflowHandle>;
  get(id: string): Promise<WorkflowHandle>;
}

export interface AiBinding {
  run(model: string, input: unknown): Promise<{ response?: string }>;
}

export interface ApiEnv {
  AI: AiBinding;
  MEMORY_AGENT: DurableObjectNamespace;
  PLAN_WORKFLOW: WorkflowBinding;
}

export interface ErrorBody {
  error: string;
}

export interface WorkflowResult {
  status: WorkflowStatus;
  result?: unknown;
}
