-- Up Migration

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE teams (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug        text NOT NULL UNIQUE,
  name        text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  team_id       uuid NOT NULL REFERENCES teams(id),
  role          text NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'admin')),
  is_active     boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE api_keys (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id      uuid NOT NULL REFERENCES teams(id),
  label        text NOT NULL,
  key_prefix   text NOT NULL UNIQUE,
  key_hash     bytea NOT NULL,
  status       text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  expires_at   timestamptz,
  last_used_at timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  revoked_at   timestamptz
);

CREATE TABLE documents (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doc_key        text NOT NULL,
  title          text NOT NULL,
  doc_type       text NOT NULL,
  visibility     text NOT NULL CHECK (visibility IN ('company', 'team')),
  owner_team_id  uuid REFERENCES teams(id),
  version        text NOT NULL,
  effective_date date NOT NULL,
  status         text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'superseded', 'archived')),
  source_file    text NOT NULL,
  mime_type      text NOT NULL,
  file_sha256    text NOT NULL,
  page_count     int,
  ingested_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (doc_key, version),
  CHECK ((visibility = 'team') = (owner_team_id IS NOT NULL))
);

CREATE TABLE sections (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id  uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  ordinal      int NOT NULL,
  level        int NOT NULL,
  heading      text NOT NULL,
  section_path text NOT NULL,
  page_start   int,
  page_end     int,
  content      text NOT NULL,
  UNIQUE (document_id, ordinal)
);

CREATE TABLE chunks (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id     uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  section_id      uuid NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
  ordinal         int NOT NULL,
  content         text NOT NULL,
  token_estimate  int NOT NULL,
  embedding       vector(768) NOT NULL,
  embedding_model text NOT NULL,
  tsv             tsvector GENERATED ALWAYS AS (to_tsvector('english', content)) STORED,
  UNIQUE (section_id, ordinal)
);

CREATE TABLE audit_logs (
  id              bigserial PRIMARY KEY,
  ts              timestamptz NOT NULL DEFAULT now(),
  request_id      text NOT NULL,
  channel         text NOT NULL CHECK (channel IN ('api', 'mcp', 'ui')),
  tool            text NOT NULL,
  team_id         uuid REFERENCES teams(id),
  principal_type  text,
  principal_ref   text,
  query           text,
  outcome         text NOT NULL CHECK (outcome IN (
    'answered', 'refused', 'results', 'no_results', 'not_found', 'listed',
    'unauthenticated', 'invalid_request', 'rate_limited', 'error'
  )),
  result_count    int,
  latency_ms      int,
  llm_provider    text,
  llm_model       text,
  fallback_used   boolean,
  internal_reason text
);

CREATE UNIQUE INDEX documents_one_active_version ON documents (doc_key) WHERE status = 'active';
CREATE INDEX documents_acl_idx ON documents (visibility, owner_team_id) WHERE status = 'active';
CREATE INDEX sections_document_idx ON sections (document_id, ordinal);
CREATE INDEX chunks_document_idx ON chunks (document_id);
CREATE INDEX chunks_section_idx ON chunks (section_id);
CREATE INDEX chunks_embedding_hnsw ON chunks USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 64);
CREATE INDEX chunks_tsv_gin ON chunks USING gin (tsv);
CREATE INDEX audit_ts_idx ON audit_logs (ts DESC);
CREATE INDEX audit_team_ts_idx ON audit_logs (team_id, ts DESC);

CREATE OR REPLACE FUNCTION audit_logs_immutable()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_logs_no_update_delete
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION audit_logs_immutable();

-- Down Migration

DROP TRIGGER IF EXISTS audit_logs_no_update_delete ON audit_logs;
DROP FUNCTION IF EXISTS audit_logs_immutable();
DROP TABLE IF EXISTS audit_logs;
DROP TABLE IF EXISTS chunks;
DROP TABLE IF EXISTS sections;
DROP TABLE IF EXISTS documents;
DROP TABLE IF EXISTS api_keys;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS teams;
DROP EXTENSION IF EXISTS vector;