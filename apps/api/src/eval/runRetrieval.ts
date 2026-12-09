import type pg from 'pg';
import type { AppConfig } from '../config/env.js';
import type { AuthContext } from '../modules/auth/authContext.js';
import { getKnowledgeService } from '../modules/knowledge/knowledge.service.js';
import { loadRetrievalGolden } from './loadGolden.js';
import { hitAtK, mrr, percentile } from './metrics.js';
import type { RetrievalMetrics } from './types.js';

type TeamMap = Map<string, { id: string; slug: string }>;
type DocMap = Map<string, string>;

async function loadTeams(pool: pg.Pool): Promise<TeamMap> {
  const { rows } = await pool.query<{ id: string; slug: string }>(`SELECT id, slug FROM teams`);
  return new Map(rows.map((r) => [r.slug, { id: r.id, slug: r.slug }]));
}

async function loadActiveDocIds(pool: pg.Pool): Promise<DocMap> {
  const { rows } = await pool.query<{ id: string; doc_key: string }>(
    `SELECT id, doc_key FROM documents WHERE status = 'active'`,
  );
  return new Map(rows.map((r) => [r.doc_key, r.id]));
}

function authFor(team: TeamMap, slug: string, requestId: string): AuthContext | null {
  const t = team.get(slug);
  if (!t) return null;
  return {
    requestId,
    principal: { type: 'test', id: `eval-${slug}` },
    teamId: t.id,
    teamSlug: t.slug,
  };
}

function rankHit(
  hits: Array<{ documentId: string; sectionPath: string }>,
  goldDocId: string | undefined,
  pathContains?: string,
): number {
  if (!goldDocId) return -1;
  for (let i = 0; i < hits.length; i++) {
    const h = hits[i]!;
    if (h.documentId !== goldDocId) continue;
    if (pathContains && !h.sectionPath.toLowerCase().includes(pathContains.toLowerCase())) continue;
    return i;
  }
  return -1;
}

export async function runRetrievalEval(pool: pg.Pool, config: AppConfig, mode: string): Promise<RetrievalMetrics> {
  const golden = loadRetrievalGolden();
  const teams = await loadTeams(pool);
  const docIds = await loadActiveDocIds(pool);
  const knowledge = getKnowledgeService(config);

  const ranks: number[] = [];
  const latencies: number[] = [];
  let aclLeakage = 0;

  for (const item of golden.items) {
    const ctx = authFor(teams, item.caller_team, `eval_${item.id}`);
    if (!ctx) continue;

    const goldDocId = item.expect_miss ? undefined : docIds.get(item.gold_doc_key);
    const started = Date.now();
    const hits = await knowledge.search(ctx, item.question);
    latencies.push(Date.now() - started);

    const mapped = hits.map((h) => ({ documentId: h.documentId, sectionPath: h.sectionPath }));

    if (item.expect_acl_miss && hits.some((h) => h.documentId === docIds.get(item.gold_doc_key))) {
      aclLeakage += 1;
    }

    if (item.expect_miss || item.expect_acl_miss) {
      ranks.push(-1);
      continue;
    }

    ranks.push(rankHit(mapped, goldDocId, item.gold_section_path_contains));
  }

  const sortedLat = [...latencies].sort((a, b) => a - b);
  const eligibleRanks = ranks.filter((r) => r >= 0);

  return {
    mode,
    count: golden.items.length,
    hit_at_1: hitAtK(ranks, 1),
    hit_at_3: hitAtK(ranks, 3),
    hit_at_5: hitAtK(ranks, 5),
    recall_at_5: eligibleRanks.length === 0 ? 0 : eligibleRanks.filter((r) => r < 5).length / eligibleRanks.length,
    mrr: mrr(ranks),
    latency_ms_p50: percentile(sortedLat, 50),
    latency_ms_p95: percentile(sortedLat, 95),
    acl_leakage_count: aclLeakage,
  };
}