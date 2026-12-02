import { z } from "zod";

const tag = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9+#._-]{0,29}$/, "Tags are 1-30 chars: letters, digits, + # . _ -");

const tags = z
  .array(tag)
  .max(10, "At most 10 tags")
  .transform((t) => [...new Set(t)]);

const language = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9+#.-]{0,29}$/, "Language must be 1-30 chars, e.g. python, c++, c#");

export const createSnippetSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(120),
  language,
  code: z.string().min(1, "Code is required").max(50_000),
  description: z.string().trim().max(1000).default(""),
  tags: tags.default([]),
});

export const updateSnippetSchema = z
  .object({
    title: createSnippetSchema.shape.title,
    language,
    code: createSnippetSchema.shape.code,
    description: z.string().trim().max(1000),
    tags,
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Provide at least one field to update");

export const listQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  language: language.optional(),
  tag: tag.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().max(300).optional(),
});

export const idSchema = z.string().uuid("Invalid snippet id");

export type CreateSnippet = z.infer<typeof createSnippetSchema>;
export type UpdateSnippet = z.infer<typeof updateSnippetSchema>;
export type ListQuery = z.infer<typeof listQuerySchema>;
