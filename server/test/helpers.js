// Boots the real Express app against a throwaway SQLite file so route tests
// exercise the same code path production does, storage included.
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * Start the API on an ephemeral port backed by a fresh database.
 * Returns a `request` helper and a `close` to run in `after`.
 */
export async function startApi() {
  const dir = mkdtempSync(join(tmpdir(), 'todos-test-'))

  // db.js reads DB_PATH at import time, so it has to be set before the first
  // import of the app. `node --test` gives each test file its own process, so
  // this stays local to the file that calls it.
  process.env.DB_PATH = join(dir, 'todos.db')

  const { app } = await import('../index.js')
  const server = app.listen(0)
  await once(server, 'listening')

  const base = `http://127.0.0.1:${server.address().port}`

  /**
   * Issue a request and return `{ status, headers, body }`. A JSON body is
   * parsed; anything else comes back as text so tests can assert on it.
   */
  async function request(method, path, { body, headers = {}, raw } = {}) {
    const init = { method, headers: { ...headers } }

    if (raw !== undefined) {
      init.body = raw
      init.headers['Content-Type'] ??= 'application/json'
    } else if (body !== undefined) {
      init.body = JSON.stringify(body)
      init.headers['Content-Type'] = 'application/json'
    }

    const response = await fetch(base + path, init)
    const text = await response.text()
    const isJson = (response.headers.get('content-type') ?? '').includes('application/json')

    return {
      status: response.status,
      headers: response.headers,
      body: isJson && text ? JSON.parse(text) : text,
    }
  }

  /** Seed a todo and return it, failing loudly if the API rejects it. */
  async function seed(title, { completed = false } = {}) {
    const created = await request('POST', '/api/todos', { body: { title } })
    if (created.status !== 201) {
      throw new Error(`seed("${title}") failed: ${created.status} ${JSON.stringify(created.body)}`)
    }
    if (!completed) return created.body

    const done = await request('PATCH', `/api/todos/${created.body.id}`, { body: { completed: true } })
    return done.body
  }

  async function close() {
    server.close()
    await once(server, 'close')
    rmSync(dir, { recursive: true, force: true })
  }

  return { base, request, seed, close }
}
