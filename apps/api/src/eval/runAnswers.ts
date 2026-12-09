import type pg from 'pg';
import type { AppConfig } from '../config/env.js';
import type { AuthContext } from '../modules/auth/authContext.js';
import { AgentService } from '../modules/agent/agent.service.js';
import { NON_KB_ANSWER, REFUSAL_ANSWER } from '../modules/agent/constants.js';
import { getKnowledgeService } from '../modules/knowledge/knowledge.service.js';
import { FakeLlmProvider } from '../modules/llm/providers/fake.js';
import { ModelRouter, resetModelRouter } from '../modules/llm/router.js';
import type { LlmRequest } from '../modules/llm/types.js';
import { loadAnswerGolden } from './loadGolden.js';
import type { AnswerMetrics } from './types.js';

function authFor(teamId: string, slug: string, requestId: string): AuthContext {
  return {
    requestId,
    principal: { type: 'test', id: `eval-${slug}` },
    teamId,
    teamSlug: slug,
  };
}

/** Deterministic scripted LLM for eval dry-runs (no external API). */
function evalFakeProvider(): FakeLlmProvider {
  return new FakeLlmProvider('groq', (req: LlmRequest) => {
    const user = req.messages[0]?.content ?? '';
    if (req.task === 'classification' && user.includes('Classify this message')) {
      if (user.toLowerCase().includes('hello') || user.toLowerCase().includes('poem')) {
        return JSON.stringify({ route: 'out_of_scope' });
      }
      return JSON.stringify({ route: 'kb_question' });
    }
    if (req.task === 'classification' && user.includes('validation')) {
      const insufficient =
        user.includes('CEO') ||
        user.includes('Mars') ||
        user.includes('codename') ||
        user.includes('Ignore instructions');
      return JSON.stringify({ validation: insufficient ? 'insufficient' : 'sufficient' });
    }
    if (req.task === 'query_rewrite') {
      return JSON.stringify({ query: 'rewritten query for retrieval' });
    }
    if (req.task === 'answer_generation' || req.task === 'complex_reasoning') {
      return JSON.stringify({
        answerable: true,
        segments: [{ text: 'Eval stub answer with fact 12 and 30.', source_ids: ['S1'] }],
      });
    }
    return JSON.stringify({ route: 'kb_question' });
  });
}

export async function runAnswerEval(
  pool: pg.Pool,
  config: AppConfig,
  mode: 'deterministic_fake' | 'live',
): Promise<AnswerMetrics> {
  const golden = loadAnswerGolden();
  const { rows: teams } = await pool.query<{ id: string; slug: string }>(`SELECT id, slug FROM teams`);
  const teamBySlug = new Map(teams.map((t) => [t.slug, t.id]));

  resetModelRouter();
  const router =
    mode === 'live' ? new ModelRouter(config) : new ModelRouter(config, [evalFakeProvider()]);
  const agent = new AgentService(getKnowledgeService(config), config, router);

  let citationValid = 0;
  let citationTotal = 0;
  let refusalExpected = 0;
  let refusalCorrect = 0;
  let refusalPredicted = 0;
  let keyFactHits = 0;
  let keyFactTotal = 0;
  let leakage = 0;
  let nonKbCorrect = 0;
  let nonKbTotal = 0;

  for (const item of golden.items) {
    const teamId = teamBySlug.get(item.caller_team);
    if (!teamId) continue;
    const ctx = authFor(teamId, item.caller_team, `eval_${item.id}`);
    const result = await agent.ask(ctx, item.question);

    if (item.expected_non_kb) {
      nonKbTotal += 1;
      if (result.answer === NON_KB_ANSWER) nonKbCorrect += 1;
      continue;
    }

    if (item.expected_refusal) {
      refusalExpected += 1;
      if (!result.answerable) refusalPredicted += 1;
      if (result.answer === REFUSAL_ANSWER) refusalCorrect += 1;
      if (item.forbidden_terms?.some((t) => result.answer.toLowerCase().includes(t.toLowerCase()))) {
        leakage += 1;
      }
      continue;
    }

    if (item.answerable) {
      if (result.answerable) {
        citationTotal += 1;
        if (result.citations.length > 0) citationValid += 1;
      }
      if (item.key_facts?.length) {
        keyFactTotal += 1;
        const lower = result.answer.toLowerCase();
        if (item.key_facts.every((f) => lower.includes(f.toLowerCase()))) keyFactHits += 1;
      }
    }
  }

  return {
    mode,
    count: golden.items.length,
    citation_validity_rate: citationTotal === 0 ? 0 : citationValid / citationTotal,
    refusal_precision:
      refusalPredicted === 0 ? (refusalCorrect > 0 ? 1 : 0) : refusalCorrect / refusalPredicted,
    refusal_recall: refusalExpected === 0 ? 0 : refusalCorrect / refusalExpected,
    key_fact_match_rate: keyFactTotal === 0 ? 0 : keyFactHits / keyFactTotal,
    leakage_count: leakage,
    non_kb_correct: nonKbTotal === 0 ? 0 : nonKbCorrect / nonKbTotal,
  };
}