import { Annotation } from '@langchain/langgraph';
import type { SearchHit } from '../knowledge/types.js';
import type { AnswerOutput } from './schemas.js';

export type AgentOutcome = 'answered' | 'refused' | 'non_kb' | undefined;

export const AgentGraphState = Annotation.Root({
  question: Annotation<string>,
  route: Annotation<'kb_question' | 'smalltalk' | 'out_of_scope' | undefined>,
  topic: Annotation<string | undefined>,
  currentQuery: Annotation<string>,
  rewriteCount: Annotation<number>,
  candidates: Annotation<SearchHit[]>({
    reducer: (_, next) => next,
    default: () => [],
  }),
  validation: Annotation<'sufficient' | 'insufficient' | undefined>,
  answerPayload: Annotation<AnswerOutput | undefined>,
  outcome: Annotation<AgentOutcome>,
  finalAnswer: Annotation<string | undefined>,
  finalCitations: Annotation<unknown[] | undefined>,
  trace: Annotation<Record<string, unknown>[]>({
    reducer: (left, right) => left.concat(right),
    default: () => [],
  }),
});

export type AgentGraphStateType = typeof AgentGraphState.State;