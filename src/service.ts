// Business logic between routes and the repository: cursors, 404s.
import * as repo from "./repository";
import { AppError, notFound } from "./errors";
import type { CreateSnippet, ListQuery, UpdateSnippet } from "./schemas";

const encodeCursor = (createdAt: string, id: string) =>
  btoa(JSON.stringify([createdAt, id])).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export function decodeCursor(cursor: string): { createdAt: string; id: string } {
  try {
    const [createdAt, id] = JSON.parse(atob(cursor.replace(/-/g, "+").replace(/_/g, "/"))) as unknown[];
    if (typeof createdAt === "string" && typeof id === "string") return { createdAt, id };
  } catch {
    /* fall through */
  }
  throw new AppError(400, "INVALID_CURSOR", "Cursor is malformed");
}

export async function search(db: D1Database, q: ListQuery) {
  const { items, hasMore } = await repo.listSnippets(db, {
    q: q.q || undefined,
    language: q.language,
    tag: q.tag,
    limit: q.limit,
    after: q.cursor ? decodeCursor(q.cursor) : undefined,
  });
  const last = items[items.length - 1];
  return { items, nextCursor: hasMore && last ? encodeCursor(last.createdAt, last.id) : null };
}

export async function get(db: D1Database, id: string) {
  const snippet = await repo.findSnippet(db, id);
  if (!snippet) throw notFound();
  return snippet;
}

export const create = (db: D1Database, input: CreateSnippet) => repo.insertSnippet(db, input);

export async function update(db: D1Database, id: string, patch: UpdateSnippet) {
  const snippet = await repo.updateSnippet(db, id, patch);
  if (!snippet) throw notFound();
  return snippet;
}

export async function remove(db: D1Database, id: string) {
  if (!(await repo.deleteSnippet(db, id))) throw notFound();
}

export const tags = (db: D1Database) => repo.listTags(db);
export const stats = (db: D1Database) => repo.languageStats(db);
