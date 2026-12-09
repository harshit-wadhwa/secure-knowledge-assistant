import { describe, expect, it } from 'vitest';
import { chunkSections } from './chunker.js';
import type { ParsedSection } from './types.js';

describe('chunkSections', () => {
  it('includes contextual header in embed text via one chunk per short section', () => {
    const sections: ParsedSection[] = [
      {
        ordinal: 0,
        level: 2,
        heading: 'Sick Leave',
        sectionPath: 'Leave Policy > Sick Leave',
        pageStart: 1,
        pageEnd: 1,
        content: 'Employees receive 12 days of paid sick leave per year.',
      },
    ];
    const chunks = chunkSections('Leave Policy', sections);
    expect(chunks[0]?.embedText).toContain('Leave Policy > Leave Policy > Sick Leave');
    expect(chunks[0]?.tokenEstimate).toBeGreaterThan(0);
  });
});