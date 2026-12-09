import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { NOT_FOUND_MESSAGE, UNAUTHORIZED_MESSAGE } from '../auth/constants.js';

export function mcpNotFound(): CallToolResult {
  return {
    isError: true,
    content: [{ type: 'text', text: NOT_FOUND_MESSAGE }],
  };
}

export function mcpUnauthorized(): CallToolResult {
  return {
    isError: true,
    content: [{ type: 'text', text: UNAUTHORIZED_MESSAGE }],
  };
}