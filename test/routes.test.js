import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

import { describe, expect, it, vi } from 'vitest'

import app from '../worker/index.js'

const MIGRATIONS = ['0001_create_todos.sql', '0002_created_at_utc.sql']

// Stand-in for the D1 binding: the same prepare/bind/first/all/run slice that
// worker/db.js uses, run against a real in-memory SQLite database seeded from
// the repo's own migrations, so the SQL under test genuinely executes.
// `beforeExec` fires just before each statement runs, which is how the
// delete-during-request race is forced.
const createDb = ({ beforeExec } = {}) => {
  const sqlite = new DatabaseSync(':memory:')
  for (const name of MIGRATIONS) {
    sqlite.exec(readFileSync(new URL(`../migrations/${name}`, import.meta.url), 'utf8'))
  }

  const prepare = (sql) => {
    const statement = (args) => ({
      bind: (...bound) => statement(bound),
      first: async () => {
        beforeExec?.(sql)
        return sqlite.prepare(sql).get(...args) ?? null
      },
      all: async () => {
        beforeExec?.(sql)
        return { results: sqlite.prepare(sql).all(...args) }
      },
      run: async () => {
        beforeExec?.(sql)
        const { changes } = sqlite.prepare(sql).run(...args)
        return { meta: { changes: Number(changes) } }
      },
    })
    return statement([])
  }

  return {
    DB: { prepare },
    sqlite,
    insert: (title, completed = false) =>
      sqlite
        .prepare('INSERT INTO todos (title, completed) VALUES (?, ?) RETURNING *')
        .get(title, completed ? 1 : 0),
    count: () => sqlite.prepare('SELECT COUNT(*) AS n FROM todos').get().n,
  }
}

const jsonInit = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body,
})

const send = (env, path, init) => app.request(path, init, env)

const post = (env, body) => send(env, '/api/todos', jsonInit('POST', body))

const patch = (env, id, body) => send(env, `/api/todos/${id}`, jsonInit('PATCH', body))

const isJson = (res) => (res.headers.get('content-type') ?? '').includes('application/json')

describe('happy paths', () => {
  it('creates a todo and returns 201 with the created row', async () => {
    const env = createDb()
    const res = await post(env, JSON.stringify({ title: '  Buy milk  ' }))

    expect(res.status).toBe(201)
    expect(await res.json()).toEqual({
      id: expect.any(Number),
      title: 'Buy milk',
      completed: false,
      createdAt: expect.any(String),
    })
  })

  it('rejects a missing title with 400 Title is required', async () => {
    const env = createDb()
    const res = await post(env, JSON.stringify({ title: '   ' }))

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Title is required' })
  })

  it('lists todos created through the API', async () => {
    const env = createDb()
    await post(env, JSON.stringify({ title: 'Buy milk' }))

    const res = await send(env, '/api/todos')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual([
      { id: 1, title: 'Buy milk', completed: false, createdAt: expect.any(String) },
    ])
  })

  it('patches a todo and returns the updated row', async () => {
    const env = createDb()
    env.insert('Buy milk')

    const res = await patch(env, 1, JSON.stringify({ completed: true }))
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ id: 1, title: 'Buy milk', completed: true })
  })

  it('deletes a todo and returns 204 with an empty body', async () => {
    const env = createDb()
    env.insert('Buy milk')

    const res = await send(env, '/api/todos/1', { method: 'DELETE' })
    expect(res.status).toBe(204)
    expect(await res.text()).toBe('')
    expect(env.count()).toBe(0)
  })

  it('returns 404 Todo not found when deleting a row that is gone', async () => {
    const env = createDb()
    const res = await send(env, '/api/todos/999', { method: 'DELETE' })

    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'Todo not found' })
  })

  it.each([
    ['a non-numeric id', 'abc'],
    ['zero', '0'],
    ['a negative id', '-1'],
    ['a trailing-dot id', '1.'],
    ['a decimal id', '1.0'],
    ['an exponent id', '1e0'],
    ['a bare-exponent id', '.1e1'],
    ['a hex id', '0x1'],
    ['a signed id', '+1'],
    ['a zero-padded id', '01'],
    ['a space-padded id', '%201'],
    ['an id past 2^53', '9007199254740993'],
  ])('rejects %s with 400 Invalid id on PATCH', async (_label, id) => {
    const env = createDb()
    const res = await patch(env, id, JSON.stringify({ completed: true }))

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid id' })
  })

  it.each([
    ['a non-numeric id', 'abc'],
    ['zero', '0'],
    ['a negative id', '-1'],
    ['a trailing-dot id', '1.'],
    ['a decimal id', '1.0'],
    ['an exponent id', '1e0'],
    ['a bare-exponent id', '.1e1'],
    ['a hex id', '0x1'],
    ['a signed id', '+1'],
    ['a zero-padded id', '01'],
    ['a space-padded id', '%201'],
    ['an id past 2^53', '9007199254740993'],
  ])('rejects %s with 400 Invalid id on DELETE', async (_label, id) => {
    const env = createDb()
    const res = await send(env, `/api/todos/${id}`, { method: 'DELETE' })

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid id' })
  })

  it('leaves the row untouched when a coerced id is rejected', async () => {
    const env = createDb()
    env.insert('the only one')

    for (const alias of ['1.0', '1e0', '0x1', '+1', '01', '%201', '1.', '.1e1']) {
      await patch(env, alias, JSON.stringify({ title: 'reached by the wrong URL' }))
      await send(env, `/api/todos/${alias}`, { method: 'DELETE' })
    }

    expect(env.count()).toBe(1)
    expect(env.sqlite.prepare('SELECT title FROM todos WHERE id = 1').get().title).toBe('the only one')
  })

  it('still accepts the largest exact integer id, as a 404 rather than a 400', async () => {
    const env = createDb()
    const res = await patch(env, '9007199254740991', JSON.stringify({ completed: true }))

    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'Todo not found' })
  })
})

// Issue #19: an unparseable body used to fall through to the title check and
// come back as "Title is required", which pointed the caller at the wrong thing.
describe('unparseable request bodies (issue #19)', () => {
  it('answers POST with 400 Request body is not valid JSON, not Title is required', async () => {
    const env = createDb()
    const res = await post(env, '{oops')

    expect(res.status).toBe(400)
    expect(isJson(res)).toBe(true)

    const body = await res.json()
    expect(body).toEqual({ error: 'Request body is not valid JSON' })
    expect(body.error).not.toBe('Title is required')
  })

  it('answers PATCH with 400 Request body is not valid JSON, not Title is required', async () => {
    const env = createDb()
    env.insert('Buy milk')

    const res = await patch(env, 1, '{oops')

    expect(res.status).toBe(400)
    expect(isJson(res)).toBe(true)

    const body = await res.json()
    expect(body).toEqual({ error: 'Request body is not valid JSON' })
    expect(body.error).not.toBe('Title is required')
  })

  it('leaves the stored todo untouched when the PATCH body cannot be parsed', async () => {
    const env = createDb()
    env.insert('Buy milk')

    await patch(env, 1, '{oops')

    expect(env.sqlite.prepare('SELECT title, completed FROM todos WHERE id = 1').get()).toMatchObject({
      title: 'Buy milk',
      completed: 0,
    })
  })
})

// Issue #1: valid JSON that is not an object (null, 42, "a", true, []) used to
// blow up the patch logic; it now degrades to an empty patch, i.e. a no-op.
describe('PATCH with a valid-JSON non-object body (issue #1)', () => {
  const bodies = [
    ['null', 'null'],
    ['a number', '42'],
    ['a string', '"a string"'],
    ['a boolean', 'true'],
    ['an array', '[1,2]'],
  ]

  it.each(bodies)('treats %s as a no-op and returns 200 with the todo unchanged', async (_label, body) => {
    const env = createDb()
    env.insert('Buy milk', true)

    const res = await patch(env, 1, body)

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      id: 1,
      title: 'Buy milk',
      completed: true,
      createdAt: expect.any(String),
    })
  })

  it.each(bodies)('still answers 404 for %s against an id that does not exist', async (_label, body) => {
    const env = createDb()
    const res = await patch(env, 999, body)

    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'Todo not found' })
  })
})

// Issue #8: every failure the Worker emits is JSON, including unknown routes and
// unexpected throws, and an unexpected throw stays opaque to the caller.
describe('error contract (issue #8)', () => {
  it('answers an unknown /api route with 404 JSON rather than plain text', async () => {
    const env = createDb()
    const res = await send(env, '/api/nope')

    expect(res.status).toBe(404)
    expect(isJson(res)).toBe(true)
    expect(await res.json()).toEqual({ error: 'Not found' })
  })

  it('answers an unknown nested /api route with 404 JSON', async () => {
    const env = createDb()
    const res = await send(env, '/api/todos/1/subtasks', { method: 'POST' })

    expect(res.status).toBe(404)
    expect(isJson(res)).toBe(true)
    expect(await res.json()).toEqual({ error: 'Not found' })
  })

  it('answers an unexpected database failure with an opaque 500', async () => {
    const failure = new Error('D1_ERROR: connection to shard todo-prod-7 refused')
    const env = {
      DB: {
        prepare: () => {
          throw failure
        },
      },
    }
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})

    const res = await send(env, '/api/todos')
    const text = await res.text()
    logged.mockRestore()

    expect(res.status).toBe(500)
    expect(isJson(res)).toBe(true)
    expect(JSON.parse(text)).toEqual({ error: 'Internal server error' })

    // Information disclosure guard: neither the thrown message nor any frame of
    // its stack may reach the caller.
    expect(text).not.toContain(failure.message)
    expect(text).not.toContain('D1_ERROR')
    expect(text).not.toContain('shard todo-prod-7')
    for (const frame of failure.stack.split('\n')) {
      expect(text).not.toContain(frame.trim())
    }
  })
})

// Issue #4: the row can be deleted between the SELECT and the UPDATE, so the
// UPDATE ... RETURNING matches nothing and updateTodo returns null. That must be
// a 404, not a 200 carrying a null body.
describe('delete during a PATCH (issue #4)', () => {
  it('answers 404 Todo not found when the row disappears between lookup and update', async () => {
    let seenSelect = false
    const env = createDb({
      beforeExec: (sql) => {
        if (sql.startsWith('SELECT')) seenSelect = true
        // Delete the row after the lookup, just before the update runs.
        if (seenSelect && sql.startsWith('UPDATE')) {
          env.sqlite.exec('DELETE FROM todos WHERE id = 1')
        }
      },
    })
    env.insert('Buy milk')

    const res = await patch(env, 1, JSON.stringify({ completed: true }))
    const body = await res.json()

    expect(seenSelect).toBe(true)
    expect(res.status).toBe(404)
    expect(body).not.toBe(null)
    expect(body).toEqual({ error: 'Todo not found' })
  })
})

// Issue #3: DELETE /api/todos (clear-all) was removed, so a stray call must not
// be able to wipe completed rows.
describe('collection-level delete is gone (issue #3)', () => {
  it('answers DELETE /api/todos with 404 and leaves every row intact', async () => {
    const env = createDb()
    env.insert('Buy milk', true)
    env.insert('Walk dog', false)
    env.insert('Pay rent', true)
    const before = env.count()

    const res = await send(env, '/api/todos', { method: 'DELETE' })

    expect(res.status).toBe(404)
    expect(isJson(res)).toBe(true)
    expect(await res.json()).toEqual({ error: 'Not found' })

    // The security property: nothing was deleted, completed rows included.
    expect(env.count()).toBe(before)
    expect(env.sqlite.prepare('SELECT COUNT(*) AS n FROM todos WHERE completed = 1').get().n).toBe(2)
  })
})

describe('rate limit middleware', () => {
  it('answers 429 Too many requests when the limiter rejects the call', async () => {
    const env = createDb()
    const res = await send(
      { ...env, API_RATE_LIMIT: { limit: async () => ({ success: false }) } },
      '/api/todos',
    )

    expect(res.status).toBe(429)
    expect(isJson(res)).toBe(true)
    expect(await res.json()).toEqual({ error: 'Too many requests' })
  })

  it('does not touch the database when the limiter rejects the call', async () => {
    const env = createDb()
    env.insert('Buy milk')

    await send(
      { ...env, API_RATE_LIMIT: { limit: async () => ({ success: false }) } },
      '/api/todos/1',
      { method: 'DELETE' },
    )

    expect(env.count()).toBe(1)
  })

  it('passes the request through when the limiter allows it', async () => {
    const env = createDb()
    env.insert('Buy milk')

    const res = await send(
      { ...env, API_RATE_LIMIT: { limit: async () => ({ success: true }) } },
      '/api/todos',
    )

    expect(res.status).toBe(200)
    expect(await res.json()).toHaveLength(1)
  })

  it('fails open when the binding is absent, as it is in local dev', async () => {
    const env = createDb()
    expect(env.API_RATE_LIMIT).toBeUndefined()

    const res = await send(env, '/api/todos')
    expect(res.status).toBe(200)
  })

  it('keys the limiter on CF-Connecting-IP when the header is present', async () => {
    const env = createDb()
    const calls = []
    const limiter = {
      limit: async (options) => {
        calls.push(options)
        return { success: true }
      },
    }

    await send({ ...env, API_RATE_LIMIT: limiter }, '/api/todos', {
      headers: { 'CF-Connecting-IP': '203.0.113.7' },
    })

    expect(calls).toEqual([{ key: '203.0.113.7' }])
  })

  it('keys the limiter on "unknown" when CF-Connecting-IP is missing', async () => {
    const env = createDb()
    const calls = []
    const limiter = {
      limit: async (options) => {
        calls.push(options)
        return { success: true }
      },
    }

    await send({ ...env, API_RATE_LIMIT: limiter }, '/api/todos')

    expect(calls).toEqual([{ key: 'unknown' }])
  })
})

// Issue #12: the list is ordered by id DESC, and toggling completed must not
// reshuffle it the way an updated-at ordering would.
describe('list ordering (issue #12)', () => {
  it('returns todos newest id first and keeps that order across a toggle', async () => {
    const env = createDb()
    env.insert('First')
    env.insert('Second')
    env.insert('Third')

    const before = await (await send(env, '/api/todos')).json()
    expect(before.map((todo) => todo.id)).toEqual([3, 2, 1])

    const toggled = await patch(env, 3, JSON.stringify({ completed: true }))
    expect(toggled.status).toBe(200)

    const after = await (await send(env, '/api/todos')).json()
    expect(after.map((todo) => todo.id)).toEqual(before.map((todo) => todo.id))
    expect(after.map((todo) => todo.completed)).toEqual([true, false, false])
  })
})
