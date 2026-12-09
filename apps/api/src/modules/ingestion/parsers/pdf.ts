import { readFile } from 'node:fs/promises';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { ContentBlock } from '../types.js';

type TextItem = {
  str: string;
  height?: number;
  fontName?: string;
};

export async function parsePdfFile(filePath: string): Promise<ContentBlock[]> {
  const data = new Uint8Array(await readFile(filePath));
  const doc = await pdfjs.getDocument({ data, useSystemFonts: true }).promise;

  const pageLines: Map<number, { text: string; height: number; fontName: string }[]> = new Map();

  for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
    const page = await doc.getPage(pageNum);
    const content = await page.getTextContent();
    const items = content.items as TextItem[];
    const lines: { text: string; height: number; fontName: string }[] = [];

    for (const item of items) {
      const text = item.str?.trim();
      if (!text) continue;
      lines.push({
        text,
        height: item.height ?? 12,
        fontName: item.fontName ?? '',
      });
    }
    pageLines.set(pageNum, lines);
  }

  const lineCounts = new Map<string, number>();
  for (const [, lines] of pageLines) {
    for (const line of lines) {
      lineCounts.set(line.text, (lineCounts.get(line.text) ?? 0) + 1);
    }
  }
  const repeated = new Set(
    [...lineCounts.entries()].filter(([, c]) => c > Math.max(2, doc.numPages / 2)).map(([t]) => t),
  );
  const pageNumberRe = /^\d+$/;

  const heights: number[] = [];
  for (const [, lines] of pageLines) {
    for (const line of lines) heights.push(line.height);
  }
  heights.sort((a, b) => a - b);
  const bodyHeight = heights[Math.floor(heights.length / 2)] ?? 12;

  const blocks: ContentBlock[] = [];
  for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
    const lines = pageLines.get(pageNum) ?? [];
    let paragraph: string[] = [];

    const flush = () => {
      const text = paragraph.join(' ').trim();
      if (text) blocks.push({ kind: 'paragraph', text, page: pageNum, fontSize: bodyHeight });
      paragraph = [];
    };

    for (const line of lines) {
      if (repeated.has(line.text) || pageNumberRe.test(line.text)) continue;

      const numbered = line.text.match(/^(\d+(?:\.\d+)*[.)]?)\s+(.+)$/);
      const isHeading = line.height > bodyHeight * 1.15 || !!numbered;
      if (isHeading) {
        flush();
        const headingText = numbered ? numbered[2]! : line.text;
        const level = numbered ? Math.min(6, numbered[1]!.split('.').length) : 2;
        blocks.push({
          kind: 'heading',
          level,
          text: headingText,
          page: pageNum,
          fontSize: line.height,
          bold: line.fontName.toLowerCase().includes('bold'),
        });
        continue;
      }
      paragraph.push(line.text);
    }
    flush();
  }

  const textLen = blocks
    .filter((b) => b.kind !== 'heading')
    .reduce((n, b) => n + b.text.length, 0);
  if (textLen < 20) {
    throw new Error(`No extractable text in PDF (scanned PDFs are unsupported): ${filePath}`);
  }

  return blocks;
}