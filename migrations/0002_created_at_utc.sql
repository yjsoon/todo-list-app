-- Migration number: 0002
-- 0001 defaulted created_at to datetime('now'), which yields `2026-08-26 08:27:07`.
-- JS reads that as local time, so stamps drift by the viewer's offset. Store UTC
-- ISO-8601 instead, and rebuild the table because SQLite cannot alter a default in place.
UPDATE todos
  SET created_at = strftime('%Y-%m-%dT%H:%M:%SZ', created_at)
  WHERE created_at NOT LIKE '%Z'
    AND strftime('%Y-%m-%dT%H:%M:%SZ', created_at) IS NOT NULL;

DROP TABLE IF EXISTS todos_new;

CREATE TABLE todos_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

INSERT INTO todos_new (id, title, completed, created_at)
  SELECT id, title, completed, created_at FROM todos;

DROP TABLE todos;

ALTER TABLE todos_new RENAME TO todos;
