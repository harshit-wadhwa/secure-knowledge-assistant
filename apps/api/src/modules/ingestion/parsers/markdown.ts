import { readFile } from 'node:fs/promises';
import type { ContentBlock } from '../types.js';

export async function parseMarkdownFile(filePath: string): Promise<ContentBlock[]> {
  const raw = await readFile(filePath, 'utf8');
  const withoutFrontmatter = raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');
  const lines = withoutFrontmatter.split(/\r?\n/);

  const blocks: ContentBlock[] = [];
  let paragraph: string[] = [];

  const flushParagraph = () => {
    const text = paragraph.join(' ').trim();
    if (text) {
      blocks.push({ kind: 'paragraph', text, page: 1 });
    }
    paragraph = [];
  };

  for (const line of lines) {
    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      flushParagraph();
      blocks.push({
        kind: 'heading',
        level: heading[1]!.length,
        text: heading[2]!.trim(),
        page: 1,
      });
      continue;
    }
    if (line.trim() === '') {
      flushParagraph();
      continue;
    }
    paragraph.push(line.trim());
  }
  flushParagraph();

  const textLen = blocks
    .filter((b) => b.kind !== 'heading')
    .reduce((n, b) => n + b.text.length, 0);
  if (textLen < 20) {
    throw new Error(`No extractable text in markdown: ${filePath}`);
  }

  return blocks;
}