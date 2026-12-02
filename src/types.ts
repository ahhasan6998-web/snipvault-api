export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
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
