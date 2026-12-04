import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { app } from "../src/app";

const call = (path: string, init?: RequestInit) => app.request(path, init, env);
const send = (method: string, path: string, body?: unknown) =>
  call(path, {
    method,
    headers: { "Content-Type": "application/json", Authorization: "Bearer test-token" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const create = async (body: object) => (await (await send("POST", "/api/snippets", body)).json()) as any;

describe("health & docs", () => {
  it("serves health and openapi", async () => {
    expect((await call("/api/health")).status).toBe(200);
    const doc = (await (await call("/api/openapi.json")).json()) as any;
    expect(doc.openapi).toMatch(/^3\./);
    expect(doc.paths["/api/snippets/{id}"]).toBeDefined();
  });

  it("returns JSON 404 for unknown API routes", async () => {
    const res = await call("/api/nope");
    expect(res.status).toBe(404);
    expect(((await res.json()) as any).error.code).toBe("NOT_FOUND");
  });
});

describe("snippet CRUD", () => {
  it("create -> get -> update -> delete", async () => {
    const res = await send("POST", "/api/snippets", {
      title: "  Hello  ", language: "Python", code: "print('hi')", tags: ["Demo", "demo", "crud"],
    });
    expect(res.status).toBe(201);
    const created = (await res.json()) as any;
    expect(created).toMatchObject({ title: "Hello", language: "python", description: "", tags: ["crud", "demo"] });

    const got = await call(`/api/snippets/${created.id}`);
    expect(got.status).toBe(200);
    expect(((await got.json()) as any).code).toBe("print('hi')");

    await new Promise((r) => setTimeout(r, 5));
    const upd = await send("PATCH", `/api/snippets/${created.id}`, { title: "Renamed", tags: ["only"] });
    expect(upd.status).toBe(200);
    const updated = (await upd.json()) as any;
    expect(updated).toMatchObject({ title: "Renamed", code: "print('hi')", tags: ["only"], createdAt: created.createdAt });
    expect(updated.updatedAt > created.updatedAt).toBe(true);

    expect((await send("DELETE", `/api/snippets/${created.id}`)).status).toBe(204);
    expect((await call(`/api/snippets/${created.id}`)).status).toBe(404);
  });

  it("deleting a snippet removes its tag links", async () => {
    const s = await create({ title: "t", language: "go", code: "x", tags: ["ephemeral-tag"] });
    await send("DELETE", `/api/snippets/${s.id}`);
    const tags = (await (await call("/api/tags")).json()) as any;
    expect(tags.items.find((t: any) => t.name === "ephemeral-tag")).toBeUndefined();
  });
});

describe("validation and errors", () => {
  it("rejects invalid create bodies with details", async () => {
    const res = await send("POST", "/api/snippets", { title: "", language: "py thon", code: "" });
    expect(res.status).toBe(400);
    const body = (await res.json()) as any;
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.details.map((d: any) => d.path).sort()).toEqual(["code", "language", "title"]);
  });

  it("rejects malformed JSON, empty patch, bad ids, bad query params", async () => {
    const bad = await call("/api/snippets", { method: "POST", body: "{nope", headers: { "Content-Type": "application/json", Authorization: "Bearer test-token" } });
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as any).error.code).toBe("INVALID_JSON");

    const s = await create({ title: "t", language: "go", code: "x" });
    expect((await send("PATCH", `/api/snippets/${s.id}`, {})).status).toBe(400);
    expect((await call("/api/snippets/not-a-uuid")).status).toBe(400);
    expect((await call("/api/snippets?limit=0")).status).toBe(400);
    expect((await call("/api/snippets?cursor=garbage")).status).toBe(400);
  });

  it("returns 404 for missing ids", async () => {
    const id = "11111111-1111-4111-8111-111111111111";
    for (const [m, body] of [["GET"], ["PATCH", { title: "x" }], ["DELETE"]] as const) {
      const res = await send(m, `/api/snippets/${id}`, body);
      expect(res.status).toBe(404);
      expect(((await res.json()) as any).error.code).toBe("NOT_FOUND");
    }
  });

  it("treats SQL metacharacters as data", async () => {
    const res = await call(`/api/snippets?q=${encodeURIComponent("'; DROP TABLE snippets; --")}`);
    expect(res.status).toBe(200);
    expect(((await res.json()) as any).items).toEqual([]);
    expect((await call("/api/snippets")).status).toBe(200);
  });
});

describe("search, filters, tags, stats", () => {
  it("includes seed data", async () => {
    const stats = (await (await call("/api/stats")).json()) as any;
    const langs = stats.items.map((i: any) => i.language);
    expect(langs).toEqual(expect.arrayContaining(["python", "typescript", "java", "cpp", "sql", "go"]));
  });

  it("searches title, description and code; filters by language and tag", async () => {
    await create({ title: "Needle in title", language: "rust", code: "fn a() {}", tags: ["findme"] });
    await create({ title: "B", language: "rust", description: "needle in description", code: "fn b() {}" });
    await create({ title: "C", language: "zig", code: "const needle = 1;", tags: ["findme"] });

    const q = async (qs: string) => ((await (await call(`/api/snippets?${qs}`)).json()) as any).items;
    expect(await q("q=needle")).toHaveLength(3);
    expect(await q("q=NEEDLE&language=rust")).toHaveLength(2);
    expect(await q("tag=findme")).toHaveLength(2);
    expect(await q("tag=findme&language=zig")).toHaveLength(1);
    expect(await q("q=100%25")).toHaveLength(0); // % is escaped, not a wildcard
  });

  it("lists tags with counts", async () => {
    await create({ title: "x", language: "lua", code: "x", tags: ["counted"] });
    await create({ title: "y", language: "lua", code: "y", tags: ["counted"] });
    const tags = (await (await call("/api/tags")).json()) as any;
    expect(tags.items.find((t: any) => t.name === "counted").count).toBe(2);
  });
});

describe("pagination", () => {
  it("walks all pages with a cursor, newest first, no duplicates", async () => {
    for (let i = 0; i < 5; i++) {
      await create({ title: `P${i}`, language: "scala", code: `${i}` });
      await new Promise((r) => setTimeout(r, 3)); // distinct created_at (ties are broken by id)
    }
    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const url = `/api/snippets?language=scala&limit=2${cursor ? `&cursor=${cursor}` : ""}`;
      const page = (await (await call(url)).json()) as any;
      seen.push(...page.items.map((s: any) => s.title));
      cursor = page.nextCursor;
      pages++;
    } while (cursor);
    expect(pages).toBe(3);
    expect(seen).toEqual(["P4", "P3", "P2", "P1", "P0"]);
  });
});

describe("write protection", () => {
  it("rejects writes without a valid token but keeps reads public", async () => {
    const body = JSON.stringify({ title: "t", language: "go", code: "x" });
    const noToken = await call("/api/snippets", { method: "POST", body });
    expect(noToken.status).toBe(401);
    expect(((await noToken.json()) as any).error.code).toBe("UNAUTHORIZED");
    const wrong = await call("/api/snippets", { method: "POST", body, headers: { Authorization: "Bearer nope" } });
    expect(wrong.status).toBe(401);
    expect((await call("/api/snippets/00000000-0000-4000-8000-000000000000", { method: "DELETE" })).status).toBe(401);
    expect((await call("/api/snippets")).status).toBe(200);
  });

  it("is read-only when no token is configured", async () => {
    const res = await app.request("/api/snippets", { method: "POST", headers: { Authorization: "Bearer " } }, { ...env, ADMIN_TOKEN: undefined });
    expect(res.status).toBe(401);
  });
});
