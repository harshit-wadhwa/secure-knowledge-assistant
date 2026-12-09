import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadAndValidateManifest } from './manifest.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../../');

describe('loadAndValidateManifest', () => {
  it('loads the project corpus manifest', async () => {
    const corpusDir = path.join(root, 'corpus');
    const result = await loadAndValidateManifest(corpusDir);
    expect(result.manifest.teams.length).toBeGreaterThanOrEqual(3);
    expect(result.manifest.documents.length).toBeGreaterThanOrEqual(10);
  });
});