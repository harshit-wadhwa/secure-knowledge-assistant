import type { ChunkDraft, ParsedSection } from './types.js';

const MAX_WORDS = 300;
const OVERLAP_WORDS = 40;

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.split(/\s+/).filter(Boolean).length * 1.3));
}

function splitWords(text: string): string[] {
  return text.split(/\s+/).filter(Boolean);
}

function chunksFromText(
  text: string,
  sectionOrdinal: number,
  header: string,
): ChunkDraft[] {
  const words = splitWords(text);
  if (words.length === 0) return [];

  const drafts: ChunkDraft[] = [];
  let start = 0;
  let ordinal = 0;

  while (start < words.length) {
    const end = Math.min(words.length, start + MAX_WORDS);
    const slice = words.slice(start, end).join(' ');
    const content = slice.trim();
    const embedText = `${header}\n${content}`;
    drafts.push({
      sectionOrdinal,
      ordinal: ordinal++,
      content,
      embedText,
      tokenEstimate: estimateTokens(embedText),
    });
    if (end >= words.length) break;
    start = Math.max(0, end - OVERLAP_WORDS);
  }

  return drafts;
}

export function chunkSections(
  documentTitle: string,
  sections: ParsedSection[],
): ChunkDraft[] {
  const all: ChunkDraft[] = [];

  for (const section of sections) {
    const header = `${documentTitle} > ${section.sectionPath}`;
    const single = chunksFromText(section.content, section.ordinal, header);
    if (single.length === 0) continue;
    if (single.length === 1) {
      all.push(single[0]!);
      continue;
    }
    all.push(...single);
  }

  if (all.length === 0) {
    throw new Error('Chunking produced no chunks');
  }
  return all;
}