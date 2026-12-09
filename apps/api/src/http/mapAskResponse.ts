import type { AskResponse } from '@ska/contracts';
import type { AgentAskResult } from '../modules/agent/agent.service.js';

export type AskResponseBody = Omit<
  AskResponse,
  'conversation_id' | 'user_message_id' | 'assistant_message_id'
>;

export function mapAskResponse(result: AgentAskResult): AskResponseBody {
  return {
    request_id: result.requestId,
    answerable: result.answerable,
    answer: result.answer,
    citations: result.citations.map((c) => ({
      ref: c.ref,
      document_id: c.document_id,
      document_title: c.document_title,
      section_id: c.section_id,
      section_heading: c.section_heading,
      section_path: c.section_path,
      version: c.version,
      effective_date: c.effective_date,
      page_start: c.page_start,
      page_end: c.page_end,
      snippet: c.snippet,
    })),
    meta: result.meta,
  };
}