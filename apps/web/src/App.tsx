import { useEffect, useMemo, useState } from "react";
import { startWorkflow, getWorkflowStatus, postChat, type WorkflowStatusResult } from "./api";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export default function App() {
  const [userId, setUserId] = useState("demo-user");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messageInput, setMessageInput] = useState("");
  const [goalInput, setGoalInput] = useState("");
  const [memorySummary, setMemorySummary] = useState("");
  const [isSending, setIsSending] = useState(false);

  const [runId, setRunId] = useState("");
  const [workflowStatus, setWorkflowStatus] = useState<WorkflowStatusResult | null>(null);
  const [isStartingWorkflow, setIsStartingWorkflow] = useState(false);

  useEffect(() => {
    if (!runId) return;
    const timer = setInterval(async () => {
      try {
        const status = await getWorkflowStatus(runId);
        setWorkflowStatus(status);
        if (status.status === "complete" || status.status === "errored") {
          clearInterval(timer);
        }
      } catch {
        clearInterval(timer);
      }
    }, 2000);

    return () => clearInterval(timer);
  }, [runId]);

  const finalPlan = useMemo(() => {
    if (!workflowStatus?.result) return "";
    if (typeof workflowStatus.result === "string") return workflowStatus.result;
    return JSON.stringify(workflowStatus.result, null, 2);
  }, [workflowStatus]);

  async function onSend() {
    const content = messageInput.trim();
    if (!content || !userId.trim()) return;

    setIsSending(true);
    setMessages((prev) => [...prev, { role: "user", content }]);
    setMessageInput("");

    try {
      const response = await postChat({ userId: userId.trim(), message: content });
      setMessages((prev) => [...prev, { role: "assistant", content: response.reply }]);
      setMemorySummary(response.memorySummary);
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: `Error: ${(error as Error).message}` }
      ]);
    } finally {
      setIsSending(false);
    }
  }

  async function onStartWorkflow() {
    const goal = goalInput.trim();
    if (!goal || !userId.trim()) return;

    setIsStartingWorkflow(true);
    setWorkflowStatus(null);

    try {
      const response = await startWorkflow({ userId: userId.trim(), goal });
      setRunId(response.runId);
    } catch (error) {
      setWorkflowStatus({
        status: "errored",
        result: { error: (error as Error).message }
      });
    } finally {
      setIsStartingWorkflow(false);
    }
  }

  return (
    <main className="container">
      <header className="header">
        <h1>AI Task Coach</h1>
        <p>Cloudflare Pages + Workers AI + Durable Objects + Workflows</p>
      </header>

      <section className="card">
        <label className="label">
          User ID
          <input value={userId} onChange={(e) => setUserId(e.target.value)} className="input" />
        </label>
      </section>

      <section className="card">
        <h2>Chat</h2>
        <div className="transcript">
          {messages.length === 0 ? (
            <p className="empty">No messages yet.</p>
          ) : (
            messages.map((m, idx) => (
              <div key={`${m.role}-${idx}`} className={`msg ${m.role}`}>
                <strong>{m.role === "user" ? "You" : "Coach"}:</strong> {m.content}
              </div>
            ))
          )}
        </div>
        <div className="row">
          <input
            className="input grow"
            placeholder="Ask for help with your tasks..."
            value={messageInput}
            onChange={(e) => setMessageInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void onSend();
            }}
          />
          <button onClick={() => void onSend()} disabled={isSending}>
            {isSending ? "Sending..." : "Send"}
          </button>
        </div>
        <p className="memory">
          <strong>Memory Summary:</strong> {memorySummary || "None yet"}
        </p>
      </section>

      <section className="card">
        <h2>Run Plan Workflow</h2>
        <div className="row">
          <input
            className="input grow"
            placeholder="Goal: e.g. Ship onboarding MVP in 2 weeks"
            value={goalInput}
            onChange={(e) => setGoalInput(e.target.value)}
          />
          <button onClick={() => void onStartWorkflow()} disabled={isStartingWorkflow}>
            {isStartingWorkflow ? "Starting..." : "Run Plan Workflow"}
          </button>
        </div>

        <div className="status">
          <p><strong>runId:</strong> {runId || "Not started"}</p>
          <p><strong>status:</strong> {workflowStatus?.status ?? "idle"}</p>
          {workflowStatus?.status === "complete" && (
            <pre className="result">{finalPlan}</pre>
          )}
          {workflowStatus?.status === "errored" && (
            <pre className="result error">{finalPlan}</pre>
          )}
        </div>
      </section>
    </main>
  );
}
