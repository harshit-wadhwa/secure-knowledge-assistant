'use client';

import type { AskCitation } from '@ska/contracts';
import { CitationChips } from './CitationChips';

export type AssistantState =
  | 'loading'
  | 'answered'
  | 'refused'
  | 'error'
  | 'rate_limited'
  | 'session_expired';

export type ChatMessage =
  | { id: string; role: 'user'; text: string }
  | {
      id: string;
      role: 'assistant';
      state: AssistantState;
      text?: string;
      citations?: AskCitation[];
      rewritten?: boolean;
    };

type Props = {
  message: ChatMessage;
  onCitationClick: (citation: AskCitation) => void;
};

export function MessageBubble({ message, onCitationClick }: Props) {
  if (message.role === 'user') {
    return (
      <div className="bubble bubble--user">
        <p>{message.text}</p>
      </div>
    );
  }

  const { state, text } = message;
  let className = 'bubble bubble--assistant';
  if (state === 'refused') className += ' bubble--refused';
  if (state === 'error' || state === 'rate_limited' || state === 'session_expired') {
    className += ' bubble--error';
  }

  const body =
    state === 'loading'
      ? 'Searching documents…'
      : text ?? 'Something went wrong. Please try again.';

  return (
    <div className={className}>
      <p>{body}</p>
      {state === 'answered' && message.citations && message.citations.length > 0 && (
        <CitationChips citations={message.citations} onSelect={onCitationClick} />
      )}
      {state === 'answered' && message.rewritten && (
        <p className="bubble__hint muted">Query was refined to improve search.</p>
      )}
    </div>
  );
}