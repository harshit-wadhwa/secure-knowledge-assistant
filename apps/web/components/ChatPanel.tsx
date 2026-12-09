'use client';

import type { AskCitation, AskResponse, ChatMessageRecord } from '@ska/contracts';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { clientErrorMessage } from '../lib/client-errors';
import { MessageBubble, type ChatMessage } from './MessageBubble';
import { SectionDrawer } from './SectionDrawer';

function newId(): string {
  return `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function fromStored(m: ChatMessageRecord): ChatMessage {
  if (m.role === 'user') {
    return { id: m.id, role: 'user', text: m.content };
  }
  const state = m.answerable ? 'answered' : 'refused';
  return {
    id: m.id,
    role: 'assistant',
    state,
    text: m.content,
    citations: m.citations ?? undefined,
    rewritten: m.meta?.rewritten,
  };
}

export function ChatPanel() {
  const router = useRouter();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [drawer, setDrawer] = useState<{
    sectionId: string;
    documentId: string;
    label: string;
  } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const scrollToEnd = useCallback(() => {
    requestAnimationFrame(() => {
      listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
    });
  }, []);

  useEffect(() => {
    void (async () => {
      const res = await fetch('/api/chat/messages');
      if (res.status === 401) {
        router.replace('/login');
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as { conversation_id: string | null; messages: ChatMessageRecord[] };
      setConversationId(data.conversation_id);
      if (data.messages.length > 0) {
        setMessages(data.messages.map(fromStored));
        scrollToEnd();
      }
    })();
  }, [router, scrollToEnd]);

  const send = async () => {
    const question = input.trim();
    if (!question || busy) return;

    const userMsg: ChatMessage = { id: newId(), role: 'user', text: question };
    const assistantId = newId();
    const loadingMsg: ChatMessage = { id: assistantId, role: 'assistant', state: 'loading' };

    setMessages((prev) => [...prev, userMsg, loadingMsg]);
    setInput('');
    setBusy(true);
    scrollToEnd();

    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          ...(conversationId ? { conversation_id: conversationId } : {}),
        }),
      });

      if (res.status === 401) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? { ...m, state: 'session_expired', text: clientErrorMessage(401) }
              : m,
          ),
        );
        router.replace('/login');
        return;
      }

      const data = (await res.json()) as AskResponse & {
        error?: { code: string; message: string };
      };

      if (!res.ok) {
        const code = data.error?.code;
        const state = res.status === 429 ? 'rate_limited' : 'error';
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  state,
                  text: data.error?.message ?? clientErrorMessage(res.status, code),
                }
              : m,
          ),
        );
        return;
      }

      setConversationId(data.conversation_id);
      const state = data.answerable ? 'answered' : 'refused';
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id === userMsg.id) {
            return { ...m, id: data.user_message_id };
          }
          if (m.id === assistantId) {
            return {
              id: data.assistant_message_id,
              role: 'assistant',
              state,
              text: data.answer,
              citations: data.citations,
              rewritten: data.meta.rewritten,
            };
          }
          return m;
        }),
      );
    } catch {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? { ...m, state: 'error', text: clientErrorMessage(500) }
            : m,
        ),
      );
    } finally {
      setBusy(false);
      scrollToEnd();
    }
  };

  const onCitation = (citation: AskCitation) => {
    setDrawer({
      sectionId: citation.section_id,
      documentId: citation.document_id,
      label: `${citation.document_title} — ${citation.section_heading}`,
    });
  };

  return (
  <div className="chat">
      <div className="chat__messages" ref={listRef} role="log" aria-live="polite" aria-relevant="additions">
        {messages.length === 0 && (
          <p className="chat__empty muted">Ask a question about documents your team can access.</p>
        )}
        {messages.map((m) => (
          <MessageBubble key={m.id} message={m} onCitationClick={onCitation} />
        ))}
      </div>
      <form
        className="chat__composer"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <label className="sr-only" htmlFor="question">
          Question
        </label>
        <textarea
          id="question"
          rows={2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              if (!busy && input.trim()) {
                void send();
              }
            }
          }}
          placeholder="How many paid sick leave days do I get?"
          disabled={busy}
          maxLength={2000}
        />
        <button type="submit" className="btn btn--primary" disabled={busy || !input.trim()}>
          {busy ? 'Sending…' : 'Ask'}
        </button>
      </form>
      <SectionDrawer
        open={drawer !== null}
        sectionId={drawer?.sectionId ?? null}
        documentId={drawer?.documentId ?? null}
        label={drawer?.label ?? null}
        onClose={() => setDrawer(null)}
      />
    </div>
  );
}