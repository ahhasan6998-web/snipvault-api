import { Hono } from "hono";
import type { Env } from "./types";
import { AppError, parse } from "./errors";
import { createSnippetSchema, idSchema, listQuerySchema, updateSnippetSchema } from "./schemas";
import * as service from "./service";
import { openapi } from "./openapi";

export const app = new Hono<{ Bindings: Env }>();

async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new AppError(400, "INVALID_JSON", "Request body must be valid JSON");
  }
}

const api = new Hono<{ Bindings: Env }>();

// Reads are public; anything that changes data needs the admin token (fails closed when unset).
api.use("*", async (c, next) => {
  if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
    const token = c.env.ADMIN_TOKEN;
    if (!token || c.req.header("Authorization") !== `Bearer ${token}`) {
      throw new AppError(401, "UNAUTHORIZED", "A valid admin token is required to change data");
    }
  }
  await next();
});

api.get("/health", (c) => c.json({ status: "ok", time: new Date().toISOString() }));
api.get("/openapi.json", (c) => c.json(openapi));

api.get("/snippets", async (c) => c.json(await service.search(c.env.DB, parse(listQuerySchema, c.req.query()))));
api.post("/snippets", async (c) => {
  const input = parse(createSnippetSchema, await readJson(c.req.raw));
  return c.json(await service.create(c.env.DB, input), 201);
});
api.get("/snippets/:id", async (c) =>
  c.json(await service.get(c.env.DB, parse(idSchema, c.req.param("id")))),
);
api.patch("/snippets/:id", async (c) => {
  const id = parse(idSchema, c.req.param("id"));
  return c.json(await service.update(c.env.DB, id, parse(updateSnippetSchema, await readJson(c.req.raw))));
});
api.delete("/snippets/:id", async (c) => {
  await service.remove(c.env.DB, parse(idSchema, c.req.param("id")));
  return c.body(null, 204);
});

api.get("/tags", async (c) => c.json({ items: await service.tags(c.env.DB) }));
api.get("/stats", async (c) => c.json({ items: await service.stats(c.env.DB) }));

app.route("/api", api);

const errorBody = (code: string, message: string, details?: unknown) => ({
  error: { code, message, ...(details !== undefined && { details }) },
});

app.notFound((c) =>
  c.req.path.startsWith("/api/")
    ? c.json(errorBody("NOT_FOUND", `No route for ${c.req.method} ${c.req.path}`), 404)
    : c.env.ASSETS.fetch(c.req.raw),
);

app.onError((err, c) => {
  if (err instanceof AppError) return c.json(errorBody(err.code, err.message, err.details), err.status);
  console.error("Unhandled error", err);
  return c.json(errorBody("INTERNAL_ERROR", "Something went wrong"), 500);
});
