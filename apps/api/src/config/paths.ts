import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function getRepoRoot(): string {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
}

export function resolveFromRepo(relativeOrAbsolute: string): string {
  return path.isAbsolute(relativeOrAbsolute)
    ? relativeOrAbsolute
    : path.resolve(getRepoRoot(), relativeOrAbsolute);
}