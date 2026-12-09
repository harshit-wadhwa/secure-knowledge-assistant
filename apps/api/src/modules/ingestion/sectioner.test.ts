import { describe, expect, it } from 'vitest';
import { sectionize } from './sectioner.js';
import type { ContentBlock } from './types.js';

describe('sectionize', () => {
  it('builds nested section paths from headings', () => {
    const blocks: ContentBlock[] = [
      { kind: 'heading', level: 1, text: 'Policy', page: 1 },
      { kind: 'heading', level: 2, text: 'Sick Leave', page: 1 },
      { kind: 'paragraph', text: 'Employees receive 12 days of paid sick leave per year.', page: 1 },
    ];
    const { sections } = sectionize(blocks);
    expect(sections).toHaveLength(1);
    expect(sections[0]?.sectionPath).toBe('Policy > Sick Leave');
    expect(sections[0]?.content).toContain('12 days');
  });

  it('falls back when no headings exist', () => {
    const blocks: ContentBlock[] = [{ kind: 'paragraph', text: 'Single block of text for fallback.', page: 2 }];
    const { sections, warnings } = sectionize(blocks);
    expect(warnings.some((w) => w.includes('No headings'))).toBe(true);
    expect(sections[0]?.heading).toContain('Page');
  });
});