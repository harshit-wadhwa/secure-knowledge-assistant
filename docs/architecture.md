# Architecture

Secure Knowledge Assistant is a **modular monorepo**: Express API (`@ska/api`), Next.js UI/BFF (`@ska/web`), and shared Zod contracts (`@ska/contracts`).

```mermaid
flowchart LR
  subgraph clients
    UI[Next.js UI]
    MCP[MCP clients]
    CURL[REST clients]
  end
  subgraph bff[Next.js BFF]
    Cookie[httpOnly JWT cookie]
  end
  subgraph api[Express API]
    Auth[AuthRegistry]
    Agent[LangGraph Agent]
    Know[KnowledgeService]
    LLM[Model Router]
    Audit[AuditService]
  end
  subgraph data[PostgreSQL + pgvector]
    Docs[(documents / sections / chunks)]
    Logs[(audit_logs)]
  end
  UI --> Cookie --> api
  MCP --> Auth
  CURL --> Auth
  Auth --> Agent
  Auth --> Know
  Agent --> Know
  Agent --> LLM
  Know --> Docs
  Agent --> Audit
  Know --> Audit
```

## Authorization

Team scope is enforced in SQL (`ScopedKnowledgeRepo`): company-wide documents OR documents owned by the caller’s team. There is **no** `team` parameter on APIs or MCP tools.

## Agent

The LangGraph workflow routes questions, retrieves ACL-scoped chunks, validates (deterministic gate + LLM grader), may rewrite **once**, generates a structured answer, and builds citations **server-side** from retrieval hits.

See [langgraph.md](./langgraph.md) (regenerate with `npm run graph:export`).

## LLM layer

The Model Router selects provider/model chains from environment variables, with retries, fallback, and circuit breaking. Agent nodes depend on the router interface, not provider names.

## Deployment

`docker compose up` runs `init` (migrate → seed → ingest with fake embeddings by default), then `api` and `web`.