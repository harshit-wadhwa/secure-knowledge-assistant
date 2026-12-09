import type pg from 'pg';
import type { AskCitation } from '@ska/contracts';
import type { AuthContext } from '../auth/authContext.js';
import type { AgentAskResult } from '../agent/agent.service.js';
import type { ChatExchangeIds, StoredChatMessage } from './types.js';

type ConversationRow = { id: string };

type MessageRow = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  answerable: boolean | null;
  citations: AskCitation[] | null;
  meta: { rewritten?: boolean } | null;
  request_id: string | null;
  created_at: Date;
};

export class ChatService {
  constructor(private readonly pool: pg.Pool) {}

  private ownerFilter(ctx: AuthContext): [string, string, string] {
    return [ctx.teamId, ctx.principal.type, ctx.principal.id];
  }

  async resolveConversation(ctx: AuthContext, conversationId?: string): Promise<string> {
    const [teamId, principalType, principalId] = this.ownerFilter(ctx);
    if (conversationId) {
      const { rows } = await this.pool.query<ConversationRow>(
        `SELECT id FROM chat_conversations
         WHERE id = $1 AND team_id = $2 AND principal_type = $3 AND principal_id = $4`,
        [conversationId, teamId, principalType, principalId],
      );
      if (!rows[0]) {
        throw new ChatConversationNotFoundError();
      }
      return rows[0].id;
    }

    const title = 'Chat';
    const created = await this.pool.query<ConversationRow>(
      `INSERT INTO chat_conversations (team_id, principal_type, principal_id, title)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [teamId, principalType, principalId, title],
    );
    return created.rows[0]!.id;
  }

  async persistExchange(
    ctx: AuthContext,
    conversationId: string | undefined,
    question: string,
    result: AgentAskResult,
  ): Promise<ChatExchangeIds> {
    const convId = await this.resolveConversation(ctx, conversationId);
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const userInsert = await client.query<{ id: string }>(
        `INSERT INTO chat_messages (conversation_id, role, content, request_id)
         VALUES ($1, 'user', $2, $3)
         RETURNING id`,
        [convId, question, ctx.requestId],
      );
      const assistantInsert = await client.query<{ id: string }>(
        `INSERT INTO chat_messages (
           conversation_id, role, content, answerable, citations, meta, request_id
         ) VALUES ($1, 'assistant', $2, $3, $4::jsonb, $5::jsonb, $6)
         RETURNING id`,
        [
          convId,
          result.answer,
          result.answerable,
          JSON.stringify(result.citations),
          JSON.stringify(result.meta),
          result.requestId,
        ],
      );
      await client.query(`UPDATE chat_conversations SET updated_at = now() WHERE id = $1`, [convId]);
      await client.query('COMMIT');
      return {
        conversation_id: convId,
        user_message_id: userInsert.rows[0]!.id,
        assistant_message_id: assistantInsert.rows[0]!.id,
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async getLatestConversationMessages(ctx: AuthContext): Promise<{
    conversation_id: string | null;
    messages: StoredChatMessage[];
  }> {
    const [teamId, principalType, principalId] = this.ownerFilter(ctx);
    const conv = await this.pool.query<ConversationRow>(
      `SELECT id FROM chat_conversations
       WHERE team_id = $1 AND principal_type = $2 AND principal_id = $3
       ORDER BY updated_at DESC
       LIMIT 1`,
      [teamId, principalType, principalId],
    );
    const conversationId = conv.rows[0]?.id ?? null;
    if (!conversationId) {
      return { conversation_id: null, messages: [] };
    }
    const messages = await this.listConversationMessages(ctx, conversationId);
    return { conversation_id: conversationId, messages };
  }

  async listConversationMessages(ctx: AuthContext, conversationId: string): Promise<StoredChatMessage[]> {
    await this.resolveConversation(ctx, conversationId);
    const { rows } = await this.pool.query<MessageRow>(
      `SELECT id, role, content, answerable, citations, meta, request_id, created_at
       FROM chat_messages
       WHERE conversation_id = $1
       ORDER BY created_at ASC`,
      [conversationId],
    );
    return rows.map((r) => ({
      id: r.id,
      role: r.role,
      content: r.content,
      answerable: r.answerable,
      citations: r.citations,
      meta: r.meta,
      request_id: r.request_id,
      created_at: r.created_at.toISOString(),
    }));
  }
}

export class ChatConversationNotFoundError extends Error {
  constructor() {
    super('Conversation not found.');
    this.name = 'ChatConversationNotFoundError';
  }
}

let chatService: ChatService | undefined;

export function getChatService(pool: pg.Pool): ChatService {
  if (!chatService) chatService = new ChatService(pool);
  return chatService;
}

export function resetChatService(): void {
  chatService = undefined;
}