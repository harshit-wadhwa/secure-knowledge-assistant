import { z } from 'zod';

export const ApiErrorBodySchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
  request_id: z.string(),
});

export type ApiErrorBody = z.infer<typeof ApiErrorBodySchema>;

export const HealthResponseSchema = z.object({
  status: z.literal('ok'),
});

export const ReadyResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  checks: z.object({
    database: z.boolean(),
    migrations: z.boolean(),
    embeddingModelGuard: z.boolean(),
  }),
});

export type ReadyResponse = z.infer<typeof ReadyResponseSchema>;

export const AskRequestSchema = z
  .object({
    question: z.string().trim().min(1).max(2000),
    conversation_id: z.string().uuid().optional(),
  })
  .strict();

export type AskRequest = z.infer<typeof AskRequestSchema>;

export const AskCitationSchema = z.object({
  ref: z.number().int().positive(),
  document_id: z.string().uuid(),
  document_title: z.string(),
  section_id: z.string().uuid(),
  section_heading: z.string(),
  section_path: z.string(),
  version: z.string(),
  effective_date: z.string(),
  page_start: z.number().int().nullable(),
  page_end: z.number().int().nullable(),
  snippet: z.string(),
});

export type AskCitation = z.infer<typeof AskCitationSchema>;

export const AskResponseSchema = z.object({
  request_id: z.string(),
  conversation_id: z.string().uuid(),
  user_message_id: z.string().uuid(),
  assistant_message_id: z.string().uuid(),
  answerable: z.boolean(),
  answer: z.string(),
  citations: z.array(AskCitationSchema),
  meta: z.object({
    rewritten: z.boolean(),
  }),
});

export type AskResponse = z.infer<typeof AskResponseSchema>;

export const ChatMessageSchema = z.object({
  id: z.string().uuid(),
  role: z.enum(['user', 'assistant']),
  content: z.string(),
  answerable: z.boolean().nullable(),
  citations: z.array(AskCitationSchema).nullable(),
  meta: z
    .object({
      rewritten: z.boolean().optional(),
    })
    .nullable(),
  request_id: z.string().nullable(),
  created_at: z.string(),
});

export type ChatMessageRecord = z.infer<typeof ChatMessageSchema>;

export const ChatHistoryResponseSchema = z.object({
  request_id: z.string(),
  conversation_id: z.string().uuid().nullable(),
  messages: z.array(ChatMessageSchema),
});

export type ChatHistoryResponse = z.infer<typeof ChatHistoryResponseSchema>;