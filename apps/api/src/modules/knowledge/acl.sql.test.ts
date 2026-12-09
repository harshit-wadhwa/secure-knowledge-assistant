import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { assertSqlHasAcl } from './acl.sql.js';

const repoPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'scopedRepo.ts');

describe('ACL SQL guard', () => {
  it('scopedRepo source contains ACL predicates on read queries', () => {
    const sql = readFileSync(repoPath, 'utf8');
    assertSqlHasAcl(sql);
    expect(sql).toContain('d.visibility =');
    expect(sql).toContain('d.owner_team_id');
  });
});