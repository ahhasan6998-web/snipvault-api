// All SQL lives here. Every value reaches D1 through prepare().bind().
import type { Snippet } from "./types";
import type { CreateSnippet, UpdateSnippet } from "./schemas";

interface Row {
  id: string;
  title: string;
  language: string;
  code: string;
  description: string;
  created_at: string;
  updated_at: string;
}

const toSnippet = (r: Row, tags: string[]): Snippet => ({
  id: r.id,
  title: r.title,
  language: r.language,
  code: r.code,
  description: r.description,
  tags,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

async function loadTags(db: D1Database, ids: string[]): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  if (ids.length === 0) return map;
  const marks = ids.map(() => "?").join(","); // only "?" placeholders are generated
  const { results } = await db
    .prepare(
      `SELECT st.snippet_id AS sid, t.name FROM snippet_tags st
       JOIN tags t ON t.id = st.tag_id WHERE st.snippet_id IN (${marks}) ORDER BY t.name`,
    )
    .bind(...ids)
    .all<{ sid: string; name: string }>();
  for (const r of results) map.set(r.sid, [...(map.get(r.sid) ?? []), r.name]);
  return map;
}

const tagStatements = (db: D1Database, id: string, tags: string[]) =>
  tags.flatMap((name) => [
    db.prepare("INSERT OR IGNORE INTO tags (name) VALUES (?)").bind(name),
    db
      .prepare("INSERT OR IGNORE INTO snippet_tags (snippet_id, tag_id) SELECT ?, id FROM tags WHERE name = ?")
      .bind(id, name),
  ]);

export async function insertSnippet(db: D1Database, input: CreateSnippet): Promise<Snippet> {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await db.batch([
    db
      .prepare(
        "INSERT INTO snippets (id, title, language, code, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(id, input.title, input.language, input.code, input.description, now, now),
    ...tagStatements(db, id, input.tags),
  ]);
  return (await findSnippet(db, id))!;
}

export async function findSnippet(db: D1Database, id: string): Promise<Snippet | null> {
  const row = await db.prepare("SELECT * FROM snippets WHERE id = ?").bind(id).first<Row>();
  if (!row) return null;
  return toSnippet(row, (await loadTags(db, [id])).get(id) ?? []);
}

export async function updateSnippet(db: D1Database, id: string, patch: UpdateSnippet): Promise<Snippet | null> {
  const sets: string[] = ["updated_at = ?"];
  const values: unknown[] = [new Date().toISOString()];
  for (const col of ["title", "language", "code", "description"] as const) {
    if (patch[col] !== undefined) {
      sets.push(`${col} = ?`); // column names come from the fixed list above
      values.push(patch[col]);
    }
  }
  const stmts = [db.prepare(`UPDATE snippets SET ${sets.join(", ")} WHERE id = ?`).bind(...values, id)];
  if (patch.tags) {
    stmts.push(db.prepare("DELETE FROM snippet_tags WHERE snippet_id = ?").bind(id));
    stmts.push(...tagStatements(db, id, patch.tags));
  }
  const [res] = await db.batch(stmts);
  if (!res || res.meta.changes === 0) return null;
  return findSnippet(db, id);
}

export async function deleteSnippet(db: D1Database, id: string): Promise<boolean> {
  const res = await db.prepare("DELETE FROM snippets WHERE id = ?").bind(id).run();
  return res.meta.changes > 0;
}

export interface ListFilters {
  q?: string | undefined;
  language?: string | undefined;
  tag?: string | undefined;
  limit: number;
  after?: { createdAt: string; id: string } | undefined;
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, "\\$&");

/** Keyset pagination over (created_at DESC, id DESC). Fetches limit+1 to detect a next page. */
export async function listSnippets(db: D1Database, f: ListFilters): Promise<{ items: Snippet[]; hasMore: boolean }> {
  const where: string[] = [];
  const values: unknown[] = [];
  if (f.q) {
    const like = `%${escapeLike(f.q)}%`;
    where.push(
      "(s.title LIKE ? ESCAPE '\\' OR s.description LIKE ? ESCAPE '\\' OR s.code LIKE ? ESCAPE '\\')",
    );
    values.push(like, like, like);
  }
  if (f.language) {
    where.push("s.language = ?");
    values.push(f.language);
  }
  if (f.tag) {
    where.push(
      "EXISTS (SELECT 1 FROM snippet_tags st JOIN tags t ON t.id = st.tag_id WHERE st.snippet_id = s.id AND t.name = ?)",
    );
    values.push(f.tag);
  }
  if (f.after) {
    where.push("(s.created_at < ? OR (s.created_at = ? AND s.id < ?))");
    values.push(f.after.createdAt, f.after.createdAt, f.after.id);
  }
  const sql = `SELECT s.* FROM snippets s ${where.length ? "WHERE " + where.join(" AND ") : ""}
    ORDER BY s.created_at DESC, s.id DESC LIMIT ?`;
  const { results } = await db
    .prepare(sql)
    .bind(...values, f.limit + 1)
    .all<Row>();
  const hasMore = results.length > f.limit;
  const rows = results.slice(0, f.limit);
  const tags = await loadTags(db, rows.map((r) => r.id));
  return { items: rows.map((r) => toSnippet(r, tags.get(r.id) ?? [])), hasMore };
}

export async function listTags(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT t.name, COUNT(*) AS count FROM tags t JOIN snippet_tags st ON st.tag_id = t.id
       GROUP BY t.id ORDER BY count DESC, t.name`,
    )
    .all<{ name: string; count: number }>();
  return results;
}

export async function languageStats(db: D1Database) {
  const { results } = await db
    .prepare("SELECT language, COUNT(*) AS count FROM snippets GROUP BY language ORDER BY count DESC, language")
    .all<{ language: string; count: number }>();
  return results;
}
