import { readFileSync } from 'node:fs';
import { resolveFromRepo } from '../config/paths.js';
import type { AnswerGoldenFile, RetrievalGoldenFile } from './types.js';

export function loadRetrievalGolden(): RetrievalGoldenFile {
  const raw = readFileSync(resolveFromRepo('eval/golden/retrieval.json'), 'utf8');
  return JSON.parse(raw) as RetrievalGoldenFile;
}

export function loadAnswerGolden(): AnswerGoldenFile {
  const raw = readFileSync(resolveFromRepo('eval/golden/answers.json'), 'utf8');
  return JSON.parse(raw) as AnswerGoldenFile;
}