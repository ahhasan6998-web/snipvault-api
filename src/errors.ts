import type { ZodType } from "zod";

export class AppError extends Error {
  constructor(
    public status: 400 | 401 | 404 | 409 | 500,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const notFound = (what = "Snippet") => new AppError(404, "NOT_FOUND", `${what} not found`);

/** Parse untrusted input with Zod; throw a 400 AppError with per-field details. */
export function parse<T>(schema: ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
    throw new AppError(400, "VALIDATION_ERROR", "Request validation failed", details);
  }
  return result.data;
}
