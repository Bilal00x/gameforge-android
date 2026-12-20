import { z } from 'zod';
import { validatePath } from './paths.js';
import { LIMITS, type AiResponse } from './types.js';

const EditSchema = z.object({
  search: z.string().min(1),
  replace: z.string(),
});

const FileChangeSchema = z
  .object({
    path: z.string(),
    content: z.string().max(LIMITS.maxFileChars).optional(),
    edits: z.array(EditSchema).min(1).max(LIMITS.maxEditsPerFile).optional(),
  })
  .superRefine((change, ctx) => {
    if ((change.content === undefined) === (change.edits === undefined)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'provide exactly one of "content" or "edits"',
      });
    }
    const problem = validatePath(change.path);
    if (problem) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['path'], message: problem });
    }
  });

const AiResponseSchema = z.object({
  explanation: z.string().max(LIMITS.maxExplanationChars),
  files: z.array(FileChangeSchema).max(LIMITS.maxFiles).default([]),
  actions: z
    .array(z.object({ type: z.string().min(1).max(40), label: z.string().max(200).optional() }))
    .max(20)
    .default([]),
});

export type ParseResult = { ok: true; value: AiResponse } | { ok: false; errors: string[] };

/**
 * Finds the JSON object in a model reply. Prose and Markdown fences sit outside the
 * outermost braces, so they are skipped. The reply text itself is never altered,
 * which keeps code that contains backticks intact.
 */
export function extractJsonObject(raw: string): string | null {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  return raw.slice(start, end + 1);
}

export function parseAiResponse(raw: string): ParseResult {
  const jsonText = extractJsonObject(raw);
  if (jsonText === null) {
    return { ok: false, errors: ['no JSON object found in the response'] };
  }

  let data: unknown;
  try {
    data = JSON.parse(jsonText);
  } catch (err) {
    return { ok: false, errors: [`invalid JSON: ${(err as Error).message}`] };
  }

  const result = AiResponseSchema.safeParse(data);
  if (!result.success) {
    return {
      ok: false,
      errors: result.error.issues.map((i) => `${i.path.join('.') || 'response'}: ${i.message}`),
    };
  }
  return { ok: true, value: result.data as AiResponse };
}
