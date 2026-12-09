# Secure Knowledge Assistant

Team-scoped document Q&A with **citations**, a **LangGraph** agent, **REST** and **MCP** APIs, and a Next.js chat UI.

## Architecture

High-level design: [docs/architecture.md](docs/architecture.md)  
Agent graph (generated): [docs/langgraph.md](docs/langgraph.md)

```mermaid
flowchart TD
  User[User / Client] --> Web[Next.js BFF]
  User --> API[Express API]
  Web -->|JWT cookie| API
  API --> Agent[LangGraph Agent]
  Agent --> Know[KnowledgeService ACL]
  Agent --> LLM[Model Router]
  Know --> DB[(Postgres + pgvector)]
```

## Prerequisites

- Node.js 22+
- Docker & Docker Compose (recommended)
- For live LLM answers: `GROQ_API_KEY` and/or `GEMINI_API_KEY` in `.env`

## Quick start (Docker)

```bash
cp .env.example .env
# Optional: set GROQ_API_KEY / GEMINI_API_KEY for real /ask answers
docker compose up --build
```

| Service | URL |
| --- | --- |
| Web UI | http://localhost:3000 |
| API health | http://localhost:4000/health |
| API ready | http://localhost:4000/ready |

The `init` service runs **migrate → seed → ingest** (fake embeddings by default for a fast first boot).

Sign in with demo users from seed output (`hr@demo.local`, `finance@demo.local`, etc.).

## Local development

```bash
cp .env.example .env
npm install
docker compose up db -d   # or use your own Postgres + DATABASE_URL
npm run migrate
npm run ingest            # EMBEDDING_PROVIDER=fake recommended first time
npm run seed
npm run dev               # API :4000
npm run dev:web           # UI :3000 — needs API_INTERNAL_URL=http://localhost:4000
```

## Environment (selected)

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres connection |
| `API_KEY_PEPPER` | HMAC pepper for API keys (32+ chars) |
| `JWT_SECRET` | JWT signing secret (32+ chars) |
| `GROQ_API_KEY` / `GEMINI_API_KEY` | LLM providers |
| `EMBEDDING_PROVIDER` | `local` \| `gemini` \| `fake` |
| `RERANK_PROVIDER` | `local` \| `llm` \| `none` |
| `RETRIEVAL_MIN_RERANK_SCORE` | Answerability gate (calibrate via `npm run eval`) |
| `API_INTERNAL_URL` | BFF → API base URL |
| `SKA_API_KEY` | MCP stdio transport key |
| `SKA_RUN_DB_INTEGRATION` | Set to `1` to run DB security integration tests |
| `SKA_EVAL_LIVE` | Set to `1` for live LLM answer eval |

Full list: [.env.example](.env.example).

## API examples

```bash
# Create a key (after seed/migrate)
npm run keys -- create --team hr --label demo

# Ask (cited answer or fixed refusal)
curl -s -X POST http://localhost:4000/ask \
  -H "Content-Type: application/json" \
  -H "X-API-Key: ska_<prefix>_<secret>" \
  -d '{"question":"How many paid sick leave days do I get?"}'

# Search / sources / section (authenticated)
curl -s -H "X-API-Key: ..." http://localhost:4000/sources
```

Unknown JSON fields such as `"team"` return **400**.

## MCP (Claude Desktop)

1. `npm run seed` — save a team API key.  
2. Configure stdio using [docs/claude-mcp-config.example.json](docs/claude-mcp-config.example.json).  
3. Or use HTTP: `POST http://localhost:4000/mcp` with `X-API-Key`.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` / `dev:web` | API / UI dev servers |
| `npm run migrate` | DB migrations |
| `npm run ingest` | Corpus → pgvector |
| `npm run seed` | Demo users & API keys |
| `npm run eval` | Retrieval + answer eval → `docs/evaluation-report.md` |
| `npm run graph:export` | Regenerate `docs/langgraph.md` |
| `npm run llm:smoke` | One-shot LLM provider check |
| `npm test` | Vitest (unit + optional integration) |

## Evaluation

Golden sets: `eval/golden/`. Run:

```bash
npm run ingest   # required for retrieval metrics
npm run eval
```

Report: [docs/evaluation-report.md](docs/evaluation-report.md) (regenerated each run).  
Live LLM judging: `SKA_EVAL_LIVE=1 npm run eval`.

## Security notes

- ACL enforced in SQL; citations rebuilt from DB rows; refusal text is a constant.
- API keys stored as HMAC hashes only; audit queries redact secrets.
- Authorized chunk text may be sent to external LLM providers when answering (documented trade-off for this assessment).
- Integration security tests: set `SKA_RUN_DB_INTEGRATION=1` and run `npm test`.

## Troubleshooting

| Issue | Check |
| --- | --- |
| Migrate/auth errors | `.env` loaded, `DATABASE_URL` correct |
| Ingest slow / OOM | `EMBEDDING_PROVIDER=fake` |
| `/ask` 503 | LLM keys / `npm run llm:smoke` |
| UI 401 | Log in again; cookie `ska_session` httpOnly |
| Empty search | Run `npm run ingest`; matching `EMBEDDING_PROVIDER` |

## Limitations

- Chat UI history is persisted in Postgres per team/principal; the agent still answers each question without prior-turn context.
- English text documents; no OCR for scanned PDFs.
- In-memory rate limit / circuit breaker (single API instance).

Demo checklist: [docs/demo-script.md](docs/demo-script.md).

See [execution-plan.md](execution-plan.md) for the full build plan.