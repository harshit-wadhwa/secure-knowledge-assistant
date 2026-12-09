# Demo script (4–5 minutes)

1. **Stack** (0:30) — `docker compose up --build` or local `npm run dev` + `npm run dev:web`. Show `/ready` on the API.
2. **UI login** (0:45) — Sign in as `hr@demo.local` (password from `npm run seed`). Show team badge.
3. **Ask with citations** (1:30) — “How many paid sick leave days do employees get?” Show answer + citation chip → section drawer.
4. **Refusal** (0:45) — Ask something not in corpus; show identical refusal text.
5. **Team isolation** (1:00) — Sign in as Finance; ask the same HR sick-leave question → refusal. Open **Sources** — list differs from HR.
6. **API + MCP** (0:45) — `curl POST /ask` with `X-API-Key`; show 401 without key. Mention Claude Desktop stdio MCP config.

Record screen + audio; keep under five minutes.