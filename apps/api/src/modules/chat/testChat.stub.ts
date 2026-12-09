import type { AuthContext } from '../auth/authContext.js';
import type { AgentAskResult } from '../agent/agent.service.js';
import type { ChatExchangeIds, StoredChatMessage } from './types.js';

const CONV = '00000000-0000-4000-8000-000000000010';
const USER_MSG = '00000000-0000-4000-8000-000000000011';
const ASST_MSG = '00000000-0000-4000-8000-000000000012';

export function createTestChatServiceStub() {
  return {
    async resolveConversation(): Promise<string> {
      return CONV;
    },
    async persistExchange(
      _ctx: AuthContext,
      _conversationId: string | undefined,
      _question: string,
      _result: AgentAskResult,
    ): Promise<ChatExchangeIds> {
      return {
        conversation_id: CONV,
        user_message_id: USER_MSG,
        assistant_message_id: ASST_MSG,
      };
    },
    async getLatestConversationMessages(): Promise<{
      conversation_id: string | null;
      messages: StoredChatMessage[];
    }> {
      return { conversation_id: null, messages: [] };
    },
    async listConversationMessages(): Promise<StoredChatMessage[]> {
      return [];
    },
  };
}