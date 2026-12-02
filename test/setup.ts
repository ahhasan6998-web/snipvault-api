import { env } from "cloudflare:workers";
import { applyD1Migrations } from "cloudflare:test";

// Real (local, in-memory) D1: apply the same migrations that production uses, incl. seed data.
await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
