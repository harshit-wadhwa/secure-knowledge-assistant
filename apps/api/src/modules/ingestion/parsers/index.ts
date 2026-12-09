import path from 'node:path';
import type { ContentBlock } from '../types.js';
import { parseDocxFile } from './docx.js';
import { parseMarkdownFile } from './markdown.js';
import { parsePdfFile } from './pdf.js';

export async function parseDocumentFile(filePath: string): Promise<ContentBlock[]> {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.pdf':
      return parsePdfFile(filePath);
    case '.docx':
      return parseDocxFile(filePath);
    case '.md':
      return parseMarkdownFile(filePath);
    default:
      throw new Error(`Unsupported file type: ${ext}`);
  }
}

export function mimeTypeForFile(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.pdf':
      return 'application/pdf';
    case '.docx':
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    case '.md':
      return 'text/markdown';
    default:
      return 'application/octet-stream';
  }
}