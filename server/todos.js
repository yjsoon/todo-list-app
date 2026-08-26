// Functional core: pure logic, no IO. Everything here takes plain values and
// returns plain values, so it can be tested without a database or a server.

/** Trim a title and report whether it is usable. */
export function parseTitle(raw) {
  const title = typeof raw === 'string' ? raw.trim() : ''
  if (!title) return { ok: false, error: 'Title is required' }
  if (title.length > 200) return { ok: false, error: 'Title must be 200 characters or fewer' }
  return { ok: true, title }
}

/**
 * Validate a partial update against an existing todo.
 * Returns the fields to persist, already normalised.
 */
export function parseUpdate(patch, existing) {
  if (!existing) return { ok: false, status: 404, error: 'Todo not found' }

  const next = { title: existing.title, completed: existing.completed }

  if ('title' in patch) {
    const parsed = parseTitle(patch.title)
    if (!parsed.ok) return { ok: false, status: 400, error: parsed.error }
    next.title = parsed.title
  }

  if ('completed' in patch) {
    if (typeof patch.completed !== 'boolean') {
      return { ok: false, status: 400, error: 'Completed must be a boolean' }
    }
    next.completed = patch.completed
  }

  return { ok: true, next }
}

/**
 * SQLite's datetime('now') stores UTC as "YYYY-MM-DD HH:MM:SS" - no "T", no
 * zone marker. `new Date` reads that as *local* time in V8 and rejects it
 * outright in stricter engines, so it has to be stamped as UTC on the way out.
 * Anything already carrying a zone is passed through untouched.
 */
const SQLITE_DATETIME = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/

export function toIsoDate(raw) {
  return SQLITE_DATETIME.test(raw) ? `${raw.replace(' ', 'T')}Z` : raw
}

/** Map a database row to the shape the API exposes. */
export function toTodo(row) {
  return {
    id: row.id,
    title: row.title,
    completed: Boolean(row.completed),
    createdAt: toIsoDate(row.created_at),
  }
}
