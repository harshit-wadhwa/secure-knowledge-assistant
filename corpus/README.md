# Document corpus

Place roughly 40 PDF and DOCX files here (HR, Finance, Engineering, and company-wide policies).

Add a `manifest.json` at this directory root. See `execution-plan.md` section 8.1 for the required shape:

- `teams[]` with `slug` and `name`
- `documents[]` with `file`, `doc_key`, `title`, `doc_type`, `visibility`, optional `team`, `version`, `effective_date`

Ingestion is implemented in Phase 2 (`npm run ingest`).