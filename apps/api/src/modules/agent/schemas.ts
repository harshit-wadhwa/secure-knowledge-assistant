import { z } from 'zod';

export const RouteSchema = z.object({
  route: z.enum(['kb_question', 'smalltalk', 'out_of_scope']),
  topic: z.string().optional(),
});

export const GradeSchema = z.object({
  validation: z.enum(['sufficient', 'insufficient']),
});

export const RewriteSchema = z.object({
  query: z.string().min(1),
});

export const AnswerSchema = z.object({
  answerable: z.boolean(),
  segments: z.array(
    z.object({
      text: z.string(),
      source_ids: z.array(z.string().regex(/^S\d+$/)).min(1),
    }),
  ),
});

export type RouteOutput = z.infer<typeof RouteSchema>;
export type GradeOutput = z.infer<typeof GradeSchema>;
export type RewriteOutput = z.infer<typeof RewriteSchema>;
export type AnswerOutput = z.infer<typeof AnswerSchema>;