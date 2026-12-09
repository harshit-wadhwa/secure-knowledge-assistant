import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';

const teamSchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
});

const documentSchema = z
  .object({
    file: z.string().min(1),
    doc_key: z.string().min(1),
    title: z.string().min(1),
    doc_type: z.enum(['policy', 'handbook', 'runbook', 'guideline']),
    visibility: z.enum(['company', 'team']),
    team: z.string().optional(),
    version: z.string().min(1),
    effective_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .superRefine((doc, ctx) => {
    if (doc.visibility === 'team' && !doc.team) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'team is required when visibility is team',
        path: ['team'],
      });
    }
    if (doc.visibility === 'company' && doc.team) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'team must not be set when visibility is company',
        path: ['team'],
      });
    }
  });

export const manifestSchema = z.object({
  teams: z.array(teamSchema).min(1),
  documents: z.array(documentSchema).min(1),
});

export type Manifest = z.infer<typeof manifestSchema>;
export type ManifestDocument = z.infer<typeof documentSchema>;

export type ValidatedManifest = {
  manifest: Manifest;
  corpusDir: string;
  warnings: string[];
};

export async function loadAndValidateManifest(corpusDir: string): Promise<ValidatedManifest> {
  const manifestPath = path.join(corpusDir, 'manifest.json');
  const raw = JSON.parse(await readFile(manifestPath, 'utf8')) as unknown;
  const manifest = manifestSchema.parse(raw);

  const teamSlugs = new Set(manifest.teams.map((t) => t.slug));
  const warnings: string[] = [];

  if (manifest.documents.length < 35 || manifest.documents.length > 45) {
    warnings.push(
      `corpus has ${manifest.documents.length} documents (expected about 40)`,
    );
  }

  const versionKeys = new Set<string>();
  for (const doc of manifest.documents) {
    if (doc.team && !teamSlugs.has(doc.team)) {
      throw new Error(`manifest document ${doc.doc_key} references unknown team: ${doc.team}`);
    }
    const vk = `${doc.doc_key}@${doc.version}`;
    if (versionKeys.has(vk)) {
      throw new Error(`duplicate doc_key+version: ${vk}`);
    }
    versionKeys.add(vk);

    const filePath = path.join(corpusDir, doc.file);
    try {
      await readFile(filePath);
    } catch {
      throw new Error(`manifest file not found: ${doc.file}`);
    }
  }

  return { manifest, corpusDir, warnings };
}