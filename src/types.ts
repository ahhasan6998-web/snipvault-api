export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  /** Secret required for writes. Unset means the API is read-only. */
  ADMIN_TOKEN?: string;
}

export interface Snippet {
  id: string;
  title: string;
  language: string;
  code: string;
  description: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}
