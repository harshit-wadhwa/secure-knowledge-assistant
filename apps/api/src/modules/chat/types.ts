import type { AskCitation } from '@ska/contracts';

export type StoredChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  answerable: boolean | null;
  citations: AskCitation[] | null;
  meta: { rewritten?: boolean } | null;
  request_id: string | null;
  created_at: string;
};

export type ChatExchangeIds = {
  conversation_id: string;
  user_message_id: string;
  assistant_message_id: string;
};