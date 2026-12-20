import { z } from 'zod';

export const MAX_MESSAGES = 50;
export const MAX_MESSAGE_CHARS = 8000;
export const MAX_SUMMARY_CHARS = 4000;

export const ChatRequestSchema = z
  .object({
    projectId: z.string().uuid().optional(),
    projectSummary: z.string().max(MAX_SUMMARY_CHARS).optional(),
    messages: z
      .array(
        z.object({
          role: z.enum(['user', 'assistant']),
          content: z.string().trim().min(1).max(MAX_MESSAGE_CHARS),
        }),
      )
      .min(1)
      .max(MAX_MESSAGES),
  })
  .superRefine((req, ctx) => {
    if (req.messages[0]?.role !== 'user') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['messages'],
        message: 'the first message must be from the user',
      });
    }
    if (req.messages.at(-1)?.role !== 'user') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['messages'],
        message: 'the last message must be from the user',
      });
    }
  });

export type ChatRequest = z.infer<typeof ChatRequestSchema>;
