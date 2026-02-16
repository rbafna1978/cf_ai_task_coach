# cf_ai_task_coach

Repository name note: this project starts with `cf_ai_` as required.

AI Task Coach is a full Cloudflare AI application with:

- Cloudflare Pages frontend (React + Vite chat UI)
- Cloudflare Worker API (`/api/chat`, `/api/workflow/start`, `/api/workflow/status`)
- Workers AI model `@cf/meta/llama-3.3-70b-instruct-fp8-fast`
- Cloudflare Workflows multi-step planning workflow
- Durable Object memory for per-user conversation, profile, and summary

## Feature Mapping to Rubric

- Chat input and responses: `apps/web` + `POST /api/chat`
- LLM integration: Workers AI in Durable Object and Workflow steps
- Workflow coordination: 4-step `PlanWorkflow`
- Memory/state: `MemoryAgentDO` stores conversation, profile, `lastSummary`
- Workflow persistence/status: run ID + polling via `GET /api/workflow/status?id=...`

## Architecture

```text
+----------------------+         +--------------------------------------+
| Cloudflare Pages     |  HTTPS  | API Worker (workers/api)             |
| React + Vite         +-------->+ /api/chat                            |
| apps/web             |         | /api/workflow/start                  |
+----------+-----------+         | /api/workflow/status                 |
           |                     +-----------------+--------------------+
           |                                       |
           | Durable Object binding                | Workflow binding
           v                                       v
+------------------------------+         +------------------------------+
| MemoryAgentDO (from agent)   |         | PlanWorkflow (from workflows)|
| conversation[], profile,     |         | 1) clarify                   |
| lastSummary                  |         | 2) generate plan             |
| Workers AI chat + summary    |         | 3) critique/refine           |
+------------------------------+         | 4) save final plan to DO     |
                                         +------------------------------+
```

## Prerequisites

- Node.js 20+
- npm 10+
- Cloudflare account
- Wrangler CLI (installed via workspace dependencies)

## Setup

1. Install dependencies:

```bash
npm install
```

2. Authenticate Wrangler:

```bash
npx wrangler login
```

3. Optional frontend env (defaults already work for local API):

```bash
cp .env.example apps/web/.env.local
```

## Local Development

Run these in separate terminals:

1. API worker (includes Durable Object + Workflow classes):
```bash
npm run dev:api
```

2. Web app:
```bash
npm run dev:web
```

Optional standalone workflows worker during development:
```bash
npm run dev:workflows
```

The chat UI runs on Vite (usually `http://localhost:5173`) and calls API worker on `http://localhost:8787` by default.

## Deploy

Deploy all components:

```bash
npm run deploy:all
```

This runs, in order:

1. `workers/api` deploy (includes exported `MemoryAgentDO` and `PlanWorkflow`)
2. `apps/web` build + Pages deploy

## Deployed URL Section

- Pages URL: `https://cf-ai-task-coach-web.pages.dev`
- API URL: `https://cf-ai-task-coach-api.<your-workers-subdomain>.workers.dev`

## API Endpoints

- `POST /api/chat`
  - Body: `{ "userId": "u1", "message": "Help me plan my week" }`
  - Returns: `{ "reply": "...", "memorySummary": "..." }`

- `POST /api/workflow/start`
  - Body: `{ "userId": "u1", "goal": "Ship MVP in 10 days" }`
  - Returns: `{ "runId": "..." }`

- `GET /api/workflow/status?id=RUN_ID`
  - Returns: `{ "status": "queued|running|complete|errored", "result": { ... } }` when complete

## Demo Prompts

Use `userId = demo-user` to show memory continuity.

1. `I prefer concise advice and care about product launch topics.`
2. `Give me a 3-step plan to prep a customer interview this week.`
3. `What do you remember about my preferences?`
4. Start workflow goal: `Launch a private beta in 2 weeks with 1 engineer.`
5. After workflow completes: `Summarize the final plan you just stored and list top risks.`

## Troubleshooting

- `AI binding missing`:
  - Ensure `[ai] binding = "AI"` exists in worker `wrangler.toml` and redeploy.

- `Durable Object class not found`:
  - Confirm `MemoryAgentDO` export exists and migration is present in `workers/api/wrangler.toml`.

- `Workflow status stays queued`:
  - Check API worker logs:
  ```bash
  npx wrangler tail --config workers/api/wrangler.toml
  ```

- `CORS error in browser`:
  - Use local frontend origin (`http://localhost:5173`) and ensure API runs at `http://localhost:8787`.

- `Pages deploy fails`:
  - Ensure project exists or allow Wrangler to create:
  ```bash
  npx wrangler pages project create cf-ai-task-coach-web
  ```
