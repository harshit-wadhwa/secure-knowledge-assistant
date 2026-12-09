import { describe, expect, it } from 'vitest';
import { buildAnswerAndCitations } from './citations.js';
import type { SearchHit } from '../knowledge/types.js';

const hit = (id: string, content: string): SearchHit => ({
  chunkId: id,
  content,
  chunkOrdinal: 0,
  sectionId: 'sec-1',
  sectionHeading: 'Heading',
  sectionPath: '1 > Heading',
  pageStart: 1,
  pageEnd: 1,
  documentId: 'doc-1',
  documentTitle: 'Doc',
  docType: 'policy',
  version: '1',
  effectiveDate: '2026-01-01',
  visibility: 'company',
  ownerTeamId: null,
  teamSlug: null,
  vectorScore: 1,
  rerankScore: 1,
  score: 1,
});

describe('buildAnswerAndCitations', () => {
  it('drops fabricated source ids', () => {
    const built = buildAnswerAndCitations([hit('c1', 'fact')], {
      answerable: true,
      segments: [{ text: 'x', source_ids: ['S9'] }],
    });
    expect(built).toBeNull();
  });

  it('builds numbered citations for valid ids', () => {
    const built = buildAnswerAndCitations([hit('c1', 'fact')], {
      answerable: true,
      segments: [{ text: 'Employees get 12 days.', source_ids: ['S1'] }],
    });
    expect(built?.citations).toHaveLength(1);
    expect(built?.answer).toContain('[1]');
  });
});