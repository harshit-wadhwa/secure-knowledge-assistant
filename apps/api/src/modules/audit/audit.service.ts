import type pg from 'pg';
import { redactForAudit } from './redact.js';

export type AuditTool =
  | 'ask'
  | 'search_knowledge'
  | 'get_document_section'
  | 'list_sources'
  | 'auth'
  | 'get_section';

export type AuditOutcome =
  | 'answered'
  | 'refused'
  | 'results'
  | 'no_results'
  | 'not_found'
  | 'listed'
  | 'unauthenticated'
  | 'invalid_request'
  | 'rate_limited'
  | 'error';

export type AuditEntry = {
  requestId: string;
  channel: 'api' | 'mcp' | 'ui';
  tool: AuditTool;
  teamId?: string | null;
  principalType?: string | null;
  principalRef?: string | null;
  query?: string | null;
  outcome: AuditOutcome;
  resultCount?: number | null;
  latencyMs?: number | null;
  llmProvider?: string | null;
  llmModel?: string | null;
  fallbackUsed?: boolean | null;
  internalReason?: string | null;
};

export class AuditService {
  constructor(private readonly pool: pg.Pool) {}

  async log(entry: AuditEntry): Promise<void> {
    try {
      await this.pool.query(
        `INSERT INTO audit_logs (
          request_id, channel, tool, team_id, principal_type, principal_ref,
          query, outcome, result_count, latency_ms, llm_provider, llm_model, fallback_used, internal_reason
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
        [
          entry.requestId,
          entry.channel,
          entry.tool,
          entry.teamId ?? null,
          entry.principalType ?? null,
          entry.principalRef ?? null,
          redactForAudit(entry.query ?? null),
          entry.outcome,
          entry.resultCount ?? null,
          entry.latencyMs ?? null,
          entry.llmProvider ?? null,
          entry.llmModel ?? null,
          entry.fallbackUsed ?? null,
          entry.internalReason ?? null,
        ],
      );
    } catch (err) {
      console.error('audit log insert failed', err);
    }
  }
}