-- SnipVault schema
CREATE TABLE snippets (
  id          TEXT PRIMARY KEY,               -- uuid v4
  title       TEXT NOT NULL,
  language    TEXT NOT NULL,
  code        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL,                  -- ISO-8601 UTC
  updated_at  TEXT NOT NULL
);

CREATE TABLE tags (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE snippet_tags (
  snippet_id TEXT    NOT NULL REFERENCES snippets(id) ON DELETE CASCADE,
  tag_id     INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (snippet_id, tag_id)
);

CREATE INDEX idx_snippets_language   ON snippets(language);
CREATE INDEX idx_snippets_created_at ON snippets(created_at DESC, id DESC);
CREATE INDEX idx_snippet_tags_tag    ON snippet_tags(tag_id);
