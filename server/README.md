# AAC Living World server (Phase 3)

Orchestration service for the Agent Automation Corp living world house.
It runs tasks through a server-side worker, answers chat as one of the
four agents, runs meetings with turns and minutes, stores layout props,
and aggregates analytics. The static client on GitHub Pages talks to
this service over HTTP and SSE.

This service is for development and local runs. It is NOT deployed to
GitHub Pages: Pages serves static files only and cannot run this code.

## How to run

Prerequisites: Node 20 or newer. TypeScript comes from the repo root
devDependencies. There are zero runtime dependencies.

```sh
cd server
npm install        # dev-only type package (@types/node), no runtime deps
npm run build      # tsc -p tsconfig.json, output in server/dist/
npm start          # node dist/index.js
```

Or from the repo root:

```sh
npx tsc -p server/tsconfig.json
node server/dist/index.js
```

Environment variables come from the shell, or from a `.env` file if
you load one yourself with your own tooling. This repo ships only
`.env.example` with EMPTY values. Never commit a filled `.env` file.

Default address: `http://127.0.0.1:3001`. Set `HOST` and `PORT` to
change it. Binding to `127.0.0.1` means the service is reachable only
from the same machine; remote access needs a reverse proxy or tunnel
that you control.

## Simulated vs live

`GET /api/status` reports the mode honestly:

- `simulated`: no LLM key is configured. The worker runs the same step
  sequence (thinking, tool, subtask done) with deterministic template
  text, and every task, chat reply, and meeting turn carries
  `simulated: true`. No network call to any model provider is made.
  Cost is always 0.
- `live`: `LLM_API_KEY` is set (and `LLM_BASE_URL` for the
  `compatible` provider). Steps call the configured provider. On
  provider error or timeout, the step retries up to `maxRetries` with
  a 1s backoff, then the task fails with the error message. Success is
  never faked: a failed provider call never produces a completed task.

Chat in live mode returns the model name in `model`. Chat in
simulated mode returns a template reply and no model name.

Meeting turns in live mode come from the model; if a turn call fails,
that turn falls back to template text marked `simulated: true` and the
meeting keeps running. Meeting minutes in live mode come from the
model; if that call fails, the template minutes are used and the
minutes text says so.

## Environment contract

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `3001` | Port to listen on. |
| `HOST` | `127.0.0.1` | Address to bind. |
| `API_KEY` | unset (no auth) | When set, every `/api` route requires `Authorization: Bearer <key>` and returns 401 otherwise. |
| `DATA_FILE` | `~/.aac-living-world/server-data.json` | JSON persistence file, outside the repo tree. `~/` expands to the home directory. |
| `WORKSPACE_DIR` | the `server/` directory | Root for the `list_files` tool. Paths escaping it are refused. |
| `LLM_PROVIDER` | `openai` | `openai`, `gemini`, `anthropic`, or `compatible` (OpenAI-compatible chat completions). |
| `LLM_API_KEY` | unset (simulated mode) | Provider key. Only from env, never from code. Never logged. |
| `LLM_MODEL` | provider default | `gpt-4o-mini`, `gemini-2.0-flash`, `claude-3-5-haiku-latest`, or `default` for `compatible`. |
| `LLM_BASE_URL` | provider default | Override. Required for `compatible` (no default). OpenAI default `https://api.openai.com/v1`, Gemini default `https://generativelanguage.googleapis.com`, Anthropic default `https://api.anthropic.com`. |
| `LLM_TIMEOUT_MS` | `30000` | Per-call provider timeout, via AbortController. |
| `TASK_TIMEOUT_MS` | `300000` | A running task past this age becomes `timed_out`. Checked between steps. |
| `TOOL_TIMEOUT_MS` | `10000` | Timeout for each tool execution. |
| `TURN_INTERVAL_MS` | `8000` | Gap between meeting turns. Minimum `2000`. |
| `COST_PER_1K_TOKENS_RP` | `0` | Rupiah per 1000 tokens. Applied to provider-reported usage only. |

## Auth, honestly

When `API_KEY` is unset, there is no auth: anyone who can reach the
port can use the API. When it is set, the client sends it as a Bearer
token from browser code. A key shipped to the browser is not a real
secret: anyone opening the page can read it. Real deployments must
restrict network access (bind to localhost behind a proxy, firewall
rules, or a tunnel) and treat the key as a light gate, not a secret.
The browser `EventSource` used for SSE cannot send an `Authorization`
header, so with a key set the client falls back to polling, as its
code already handles.

CORS allows any origin, because the static client runs on GitHub Pages
while this service runs elsewhere. `OPTIONS` preflight requests are
answered without auth.

## Endpoints

All paths are under `/api` and use JSON in and out. Errors are JSON
`ApiErrorBody` (`{ error, detail? }`) with 400 for validation, 401 for
missing or wrong auth, 404 for unknown ids, 409 for illegal
transitions, and 502 when the model provider fails a chat request.
Unknown routes return 404 JSON, never HTML.

| Method and path | Request body | Response |
| --- | --- | --- |
| `GET /api/status` | | `StatusResponse`. `provider` and `model` only when live. |
| `GET /api/tasks` | | `TaskRecord[]`, newest first. |
| `POST /api/tasks` | `TaskInput` | `201 TaskRecord`. `requiresApproval: true` starts as `awaiting_approval`, otherwise `queued`. Unknown assignee ids fall back to `bimo`. |
| `GET /api/tasks/:id` | | `TaskRecord`. |
| `POST /api/tasks/:id/run` | | `TaskRecord`. Only from `queued`; `409` while `awaiting_approval`. |
| `POST /api/tasks/:id/pause` | | `TaskRecord`. Only from `running`. Applies at the next subtask boundary. |
| `POST /api/tasks/:id/resume` | | `TaskRecord`. Only from `paused`. |
| `POST /api/tasks/:id/cancel` | | `TaskRecord`. From `queued`, `awaiting_approval`, `running`, or `paused`. |
| `POST /api/tasks/:id/retry` | | `TaskRecord`. From `failed`, `cancelled`, or `timed_out`. Attempts are kept; finished subtasks stay finished; the artifact is cleared for the new run. |
| `POST /api/tasks/:id/approve` | optional `{ approvedBy }` | `TaskRecord`. Only from `awaiting_approval`. Default approver is `Abi (Owner)`. |
| `GET /api/tasks/:id/artifact` | | `ArtifactRecord`. `404` until the task has an artifact. |
| `GET /api/events` | | SSE stream of `ServerEvent` objects as `data:` lines, plus a `ping` event every 15s. |
| `POST /api/chat` | `ChatRequest` | `ChatResponse`. |
| `GET /api/meetings` | | `MeetingRecord[]`, newest first. |
| `POST /api/meetings` | `MeetingInput` | `201 MeetingRecord`. Unknown invitee ids are dropped; at least one known agent is required. |
| `GET /api/meetings/:id` | | `MeetingRecord`. |
| `POST /api/meetings/:id/start` | | `MeetingRecord`. Only from `scheduled`. |
| `POST /api/meetings/:id/end` | | `MeetingRecord`. Only from `active`. Writes `minutes`. |
| `POST /api/meetings/:id/action-items` | `{ title, assigneeId }` | `201 MeetingRecord` (the whole meeting, as the client expects). |
| `PATCH /api/meetings/:id/action-items/:itemId` | `{ done?, createTask? }` | `{ meeting: MeetingRecord, taskId? }`. With `createTask: true` a queued task is created from the item; an existing `taskId` is reused, never duplicated. |
| `GET /api/layout` | | `LayoutProp[]` (a bare array, as the client expects). |
| `PUT /api/layout` | `{ props: LayoutProp[] }` | `LayoutProp[]`, and a `layout.changed` SSE event. |
| `GET /api/analytics` | | `AnalyticsResponse`. |
| `POST /api/analytics/activity` | `{ minutes: Record<string, number> }` | `AnalyticsResponse`. See the activity split below. |

Task lifecycle: `queued`, then `awaiting_approval` only when
`requiresApproval` is true, then `running`, then `completed`,
`failed`, `cancelled`, or `timed_out`. `paused` overlays `running`.

Each running subtask emits, in order: `llm.thinking`,
`tool.executing` (tool `write_artifact`), `tool.completed`, then
`subtask.completed`. Progress is completed subtasks over total
subtasks, times 100. A task with no subtasks gets one implicit
subtask from its own title. With `autoDecompose: true` the task gets
the fixed four subtasks (plan, implement, check, hand over) used by
the local simulation, instead of the supplied list. `deadlineMinutes`
is accepted but has no field on `TaskRecord` and does not change the
timeout; `TASK_TIMEOUT_MS` governs. The `cancelled` meeting status
exists in the protocol but no endpoint sets it in this phase.

## Tools

Allowlisted tools only, executed server-side, each with a timeout and
an audit entry in the task event log (tool name plus a short args
summary, never secrets):

- `write_artifact`: appends a section to the in-progress artifact.
  This is the tool the worker uses for every subtask.
- `read_note`: returns a built-in knowledge note about the house and
  the team. No filesystem reads. Its text is included as context in
  live model prompts.
- `list_files`: lists the top-level entries of `WORKSPACE_DIR` only.
  Any path escaping that directory is refused.

There is deliberately NO tool that sends email, publishes, deletes,
or runs shell commands. External actions are not available and need
a future approval-gated tool.

## Persistence

State is a single JSON file (see `DATA_FILE`), written atomically
through a temp file plus rename, on every mutation. It holds tasks,
meetings, layout props, merged activity minutes, and the chat
counter. The file is created with its parent directory if needed, and
it always lives outside the repo tree. Nothing is written inside the
repo tree by a server run except the `server/dist/` build output.

On boot, a corrupt or missing file starts empty (a warning is logged,
the server still boots). Work interrupted by a restart cannot resume
mid-step: tasks left `running` return to `queued` with their in-flight
subtask back to `pending`, meetings left `active` return to
`scheduled`, and paused tasks stay paused. Supabase and Postgres
persistence are out of scope until Phase 5; no database dependency
is used here.

## Analytics and the activity split

`GET /api/analytics` aggregates stored tasks, meetings, and the chat
counter. `totals.failed` counts `failed` only, `totals.running`
counts `running` only, and `totals.queued` counts `queued` plus
`awaiting_approval`, matching the local simulation. `costRp` and
`tokensUsed` sum provider-reported usage across tasks; simulated
work always costs 0.

`activityMinutes` is split honestly: the visual clock lives in the
browser, so the client owns those minutes. `POST
/api/analytics/activity` reports cumulative totals per key, and the
server keeps the highest value reported for each key (max merge, the
same rule the client applies locally), so repeat reports are safe.
The client also merges its own local minutes with `Math.max` on top
of `GET /api/analytics` before displaying.
