-- Migration number: 0002
-- 0001 defaulted created_at to datetime('now'), which yields `2026-08-26 08:27:07`.
-- JS reads that as local time, so stamps drift by the viewer's offset. Store UTC
-- ISO-8601 instead, and rebuild the table because SQLite cannot alter a default in place.
--
-- Deliberately NOT prefixed with `DROP TABLE IF EXISTS todos_new`. If a rebuild is
-- ever interrupted between the drop and the rename below, todos_new holds the only
-- copy of the data -- so this must fail loudly on a retry rather than clear the
-- wreckage. Recover by renaming todos_new back to todos, then re-running.
--
-- The rebuild carries no indexes, triggers or views, because 0001 creates none. Add
-- a recreate step here if that ever changes: a view over todos will abort the rename.
UPDATE todos
  SET created_at = strftime('%Y-%m-%dT%H:%M:%SZ', created_at)
  WHERE created_at NOT LIKE '%Z'
    AND strftime('%Y-%m-%dT%H:%M:%SZ', created_at) IS NOT NULL;

CREATE TABLE todos_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

INSERT INTO todos_new (id, title, completed, created_at)
  SELECT id, title, completed, created_at FROM todos;

-- Copying rows carries the AUTOINCREMENT high-water mark with them, but an empty
-- table copies nothing and would restart ids at 1 -- handing a new task an id a
-- stale client still believes it holds. Plant the old mark and remove the row:
-- AUTOINCREMENT never lowers a sequence, so deleting it leaves the mark behind.
INSERT INTO todos_new (id, title)
  SELECT seq, '__sequence placeholder__' FROM sqlite_sequence
  WHERE name = 'todos' AND seq > 0 AND NOT EXISTS (SELECT 1 FROM todos_new);

DELETE FROM todos_new WHERE title = '__sequence placeholder__';

DROP TABLE todos;

ALTER TABLE todos_new RENAME TO todos;
