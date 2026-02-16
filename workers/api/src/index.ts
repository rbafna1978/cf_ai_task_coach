import { handleRequest } from "./routes";
import type { ApiEnv } from "./types";

export { MemoryAgentDO } from "../../agent/src/agent";
export { PlanWorkflow } from "../../workflows/src/workflow";

export default {
  async fetch(request: Request, env: ApiEnv, ctx: ExecutionContext): Promise<Response> {
    return handleRequest(request, env, ctx);
  }
};
