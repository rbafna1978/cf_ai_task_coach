import {
  WorkflowEntrypoint,
  type WorkflowEvent,
  type WorkflowStep
} from "cloudflare:workers";
import type { PlanWorkflowEnv, PlanWorkflowParams, PlanWorkflowResult } from "./types";

const MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

async function askAI(env: PlanWorkflowEnv, system: string, user: string): Promise<string> {
  const result = await env.AI.run(MODEL, {
    messages: [
      { role: "system", content: system },
      { role: "user", content: user }
    ],
    temperature: 0.2,
    max_tokens: 700
  });
  return result.response?.trim() || "No output generated.";
}

export class PlanWorkflow extends WorkflowEntrypoint<PlanWorkflowEnv, PlanWorkflowParams> {
  async run(
    event: WorkflowEvent<PlanWorkflowParams>,
    step: WorkflowStep
  ): Promise<PlanWorkflowResult> {
    const { userId, goal } = event.payload;

    const clarification = await step.do("clarify-goal", async () => {
      return askAI(
        this.env,
        "You clarify goals for task planning. If the goal is specific, state inferred assumptions. Otherwise ask 2-3 concise clarification questions.",
        `Goal: ${goal}`
      );
    });

    const draftPlan = await step.do("generate-structured-plan", async () => {
      return askAI(
        this.env,
        "You generate a structured execution plan with sections: Steps, Timeline, Risks. Keep it concise and actionable.",
        `Goal: ${goal}\nClarification output:\n${clarification}`
      );
    });

    const refinedPlan = await step.do("critique-and-refine", async () => {
      return askAI(
        this.env,
        "Critique the plan for missing constraints, sequencing issues, and risk gaps. Return a tightened final plan with Steps, Timeline, Risks, and Success Checks.",
        `Goal: ${goal}\nDraft plan:\n${draftPlan}`
      );
    });

    await step.do("save-final-plan-to-memory", async () => {
      const id = this.env.MEMORY_AGENT.idFromName("memory-agent-global");
      const stub = this.env.MEMORY_AGENT.get(id);
      const response = await stub.fetch("https://memory/save_workflow", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          userId,
          runId: event.instanceId,
          result: refinedPlan
        })
      });

      if (!response.ok) {
        const text = await response.text();
        throw new Error(`Failed to save workflow result: ${text}`);
      }

      return { saved: true };
    });

    return {
      status: "complete",
      userId,
      goal,
      clarification,
      plan: refinedPlan
    };
  }
}

export default {
  fetch(): Response {
    return new Response("Use API worker endpoints to start and check workflows.", { status: 404 });
  }
};
