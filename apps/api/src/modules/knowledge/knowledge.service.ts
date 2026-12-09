import type pg from 'pg';
import type { AppConfig } from '../../config/env.js';
import { activeEmbeddingModelId, loadConfig } from '../../config/env.js';
import { getPool, registerPgVectorTypes } from '../../db/pool.js';
import type { AuthContext } from '../auth/authContext.js';
import { createEmbeddingProvider } from '../embeddings/factory.js';
import { createReranker } from '../rerank/factory.js';
import { ScopedKnowledgeRepo } from './scopedRepo.js';
import type { SearchHit, SectionDetail, SourceSummary } from './types.js';

export class KnowledgeService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly config: AppConfig = loadConfig(),
  ) {}

  private async withRepo<T>(
    ctx: AuthContext,
    fn: (repo: ScopedKnowledgeRepo) => Promise<T>,
  ): Promise<T> {
    const client = await this.pool.connect();
    try {
      await registerPgVectorTypes(client);
      await client.query('BEGIN');
      const repo = new ScopedKnowledgeRepo(client, ctx);
      const result = await fn(repo);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async search(ctx: AuthContext, query: string, topK?: number): Promise<SearchHit[]> {
    const embedder = createEmbeddingProvider(this.config);
    const reranker = createReranker(this.config);
    const embeddingModel = activeEmbeddingModelId(this.config);
    const limit = topK ?? this.config.RETRIEVAL_TOP_K;
    const candidateLimit = this.config.RERANK_CANDIDATES;

    const queryVec = await embedder.embedQuery(query);

    return this.withRepo(ctx, async (repo) => {
      const candidates = await repo.vectorSearch({
        queryEmbedding: queryVec,
        embeddingModel,
        limit: candidateLimit,
      });
      if (candidates.length === 0) return [];

      const reranked = await reranker.rerank(
        query,
        candidates.map((c) => ({ id: c.chunkId, text: c.content })),
      );
      const scoreById = new Map(reranked.map((r) => [r.id, r.score]));

      const enriched = candidates
        .map((c) => {
          const rerankScore = scoreById.get(c.chunkId) ?? 0;
          return { ...c, rerankScore, score: rerankScore };
        })
        .filter((c) => c.score >= this.config.RETRIEVAL_MIN_RERANK_SCORE)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);

      return enriched;
    });
  }

  async getSection(
    ctx: AuthContext,
    documentId: string,
    sectionId: string,
  ): Promise<SectionDetail | null> {
    return this.withRepo(ctx, (repo) => repo.getSection(documentId, sectionId));
  }

  async listSources(
    ctx: AuthContext,
    params: { query?: string; docType?: string; includeSections?: boolean } = {},
  ): Promise<SourceSummary[]> {
    return this.withRepo(ctx, (repo) =>
      repo.listSources({
        query: params.query,
        docType: params.docType,
        includeSections: params.includeSections ?? false,
      }),
    );
  }
}

let service: KnowledgeService | undefined;

export function getKnowledgeService(config?: AppConfig): KnowledgeService {
  if (!service) {
    const cfg = config ?? loadConfig();
    service = new KnowledgeService(getPool(cfg), cfg);
  }
  return service;
}