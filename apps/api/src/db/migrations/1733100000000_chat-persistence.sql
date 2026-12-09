-- Up Migration

CREATE TABLE chat_conversations (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id        uuid NOT NULL REFERENCES teams(id),
  principal_type text NOT NULL,
  principal_id   text NOT NULL,
  title          text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE chat_messages (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id  uuid NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
  role             text NOT NULL CHECK (role IN ('user', 'assistant')),
  content          text NOT NULL,
  answerable       boolean,
  citations        jsonb,
  meta             jsonb,
  request_id       text,
  created_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX chat_conversations_owner_updated_idx
  ON chat_conversations (team_id, principal_type, principal_id, updated_at DESC);

CREATE INDEX chat_messages_conversation_created_idx
  ON chat_messages (conversation_id, created_at ASC);

-- Down Migration

DROP TABLE IF EXISTS chat_messages;
DROP TABLE IF EXISTS chat_conversations;