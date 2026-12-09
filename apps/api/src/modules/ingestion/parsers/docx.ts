import { readFile } from 'node:fs/promises';
import mammoth from 'mammoth';
import { parse } from 'node-html-parser';
import type { ContentBlock } from '../types.js';

export async function parseDocxFile(filePath: string): Promise<ContentBlock[]> {
  const buffer = await readFile(filePath);
  const { value: html } = await mammoth.convertToHtml({ buffer });
  const root = parse(html);
  const blocks: ContentBlock[] = [];
  const page = 1;

  const elements = root.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,table');
  for (const el of elements) {
    const tag = el.tagName?.toLowerCase() ?? '';
    const text = el.text.replace(/\s+/g, ' ').trim();
    if (!text) continue;

    if (/^h[1-6]$/.test(tag)) {
      blocks.push({ kind: 'heading', level: Number(tag[1]), text, page });
      continue;
    }
    if (tag === 'table') {
      const rows = el.querySelectorAll('tr').map((tr) => tr.text.replace(/\s+/g, ' ').trim());
      blocks.push({ kind: 'table', text: rows.filter(Boolean).join('\n'), page });
      continue;
    }
    blocks.push({ kind: 'paragraph', text, page });
  }

  const textLen = blocks
    .filter((b) => b.kind !== 'heading')
    .reduce((n, b) => n + b.text.length, 0);
  if (textLen < 20) {
    throw new Error(`No extractable text in DOCX (scanned PDFs are unsupported): ${filePath}`);
  }

  return blocks;
}