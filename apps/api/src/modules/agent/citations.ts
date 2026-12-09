import type { SearchHit } from '../knowledge/types.js';
import type { AnswerOutput } from './schemas.js';

export type AgentCitation = {
  ref: number;
  document_id: string;
  document_title: string;
  section_id: string;
  section_heading: string;
  section_path: string;
  version: string;
  effective_date: string;
  page_start: number | null;
  page_end: number | null;
  snippet: string;
};

function labelHits(hits: SearchHit[]): string {
  return hits
    .map((h, i) => {
      const label = `S${i + 1}`;
      return `${label} | ${h.documentTitle} | ${h.sectionHeading}\n${h.content.slice(0, 1200)}`;
    })
    .join('\n\n');
}

export function formatChunksForLlm(hits: SearchHit[]): string {
  if (hits.length === 0) return '(none)';
  return labelHits(hits.slice(0, 5));
}

export function buildAnswerAndCitations(
  hits: SearchHit[],
  answer: AnswerOutput,
): { answer: string; citations: AgentCitation[] } | null {
  const visible = hits.slice(0, 5);
  const byLabel = new Map<string, SearchHit>(visible.map((h, i) => [`S${i + 1}`, h]));

  const citations: AgentCitation[] = [];
  const refByLabel = new Map<string, number>();
  const parts: string[] = [];

  for (const segment of answer.segments) {
    const refs: number[] = [];
    for (const sid of segment.source_ids) {
      const hit = byLabel.get(sid);
      if (!hit) return null;
      let ref = refByLabel.get(sid);
      if (ref === undefined) {
        ref = citations.length + 1;
        refByLabel.set(sid, ref);
        citations.push({
          ref,
          document_id: hit.documentId,
          document_title: hit.documentTitle,
          section_id: hit.sectionId,
          section_heading: hit.sectionHeading,
          section_path: hit.sectionPath,
          version: hit.version,
          effective_date: hit.effectiveDate,
          page_start: hit.pageStart,
          page_end: hit.pageEnd,
          snippet: hit.content.slice(0, 280),
        });
      }
      refs.push(ref);
    }
    const markers = [...new Set(refs)]
      .sort((a, b) => a - b)
      .map((r) => `[${r}]`)
      .join('');
    parts.push(`${segment.text.trim()}${markers}`);
  }

  if (parts.length === 0 || citations.length === 0) return null;
  return { answer: parts.join(' '), citations };
}