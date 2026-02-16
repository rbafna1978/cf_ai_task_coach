export interface PlanWorkflowParams {
  userId: string;
  goal: string;
}

export interface PlanWorkflowResult {
  status: "complete";
  userId: string;
  goal: string;
  clarification: string;
  plan: string;
}

export interface PlanWorkflowEnv {
  AI: {
    run(model: string, input: unknown): Promise<{ response?: string }>;
  };
  MEMORY_AGENT: DurableObjectNamespace;
}
