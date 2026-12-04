const ref = (n: string) => ({ $ref: `#/components/schemas/${n}` });
const json = (schema: object) => ({ "application/json": { schema } });
const err = (description: string) => ({ description, content: json(ref("Error")) });
const idParam = { name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } };

export const openapi = {
  openapi: "3.0.3",
  info: { title: "SnipVault API", version: "1.0.0", description: "Code snippet manager REST API." },
  paths: {
    "/api/snippets": {
      get: {
        summary: "Search and list snippets (keyset pagination)",
        parameters: [
          { name: "q", in: "query", schema: { type: "string" }, description: "Substring match on title, description, code" },
          { name: "language", in: "query", schema: { type: "string" } },
          { name: "tag", in: "query", schema: { type: "string" } },
          { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 50, default: 20 } },
          { name: "cursor", in: "query", schema: { type: "string" }, description: "nextCursor from a previous page" },
        ],
        responses: { "200": { description: "A page of snippets", content: json(ref("SnippetPage")) }, "400": err("Invalid query") },
      },
      post: {
        summary: "Create a snippet", security: [{ adminToken: [] }],
        requestBody: { required: true, content: json(ref("SnippetInput")) },
        responses: { "201": { description: "Created", content: json(ref("Snippet")) }, "400": err("Validation error") },
      },
    },
    "/api/snippets/{id}": {
      get: { summary: "Get a snippet", parameters: [idParam], responses: { "200": { description: "OK", content: json(ref("Snippet")) }, "400": err("Bad id"), "404": err("Not found") } },
      patch: {
        summary: "Partially update a snippet (tags, if given, replace the existing set)", security: [{ adminToken: [] }],
        parameters: [idParam],
        requestBody: { required: true, content: json(ref("SnippetInput")) },
        responses: { "200": { description: "Updated", content: json(ref("Snippet")) }, "400": err("Validation error"), "404": err("Not found") },
      },
      delete: { summary: "Delete a snippet", security: [{ adminToken: [] }], parameters: [idParam], responses: { "204": { description: "Deleted" }, "404": err("Not found") } },
    },
    "/api/tags": { get: { summary: "Tags with usage counts", responses: { "200": { description: "OK" } } } },
    "/api/stats": { get: { summary: "Snippet count per language", responses: { "200": { description: "OK" } } } },
    "/api/health": { get: { summary: "Health check", responses: { "200": { description: "OK" } } } },
  },
  components: {
    securitySchemes: { adminToken: { type: "http", scheme: "bearer", description: "Required for writes; 401 otherwise" } },
    schemas: {
      Snippet: {
        type: "object",
        properties: {
          id: { type: "string", format: "uuid" },
          title: { type: "string" },
          language: { type: "string" },
          code: { type: "string" },
          description: { type: "string" },
          tags: { type: "array", items: { type: "string" } },
          createdAt: { type: "string", format: "date-time" },
          updatedAt: { type: "string", format: "date-time" },
        },
      },
      SnippetInput: {
        type: "object",
        required: ["title", "language", "code"],
        properties: {
          title: { type: "string", maxLength: 120 },
          language: { type: "string" },
          code: { type: "string", maxLength: 50000 },
          description: { type: "string", maxLength: 1000 },
          tags: { type: "array", maxItems: 10, items: { type: "string" } },
        },
      },
      SnippetPage: {
        type: "object",
        properties: { items: { type: "array", items: ref("Snippet") }, nextCursor: { type: "string", nullable: true } },
      },
      Error: {
        type: "object",
        properties: {
          error: {
            type: "object",
            required: ["code", "message"],
            properties: { code: { type: "string" }, message: { type: "string" }, details: {} },
          },
        },
      },
    },
  },
};
