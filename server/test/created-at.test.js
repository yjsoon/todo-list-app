// createdAt has to be a timestamp a client can parse without guessing a zone.
import assert from 'node:assert/strict'
import { after, before, describe, test } from 'node:test'

import { startApi } from './helpers.js'
import { toIsoDate, toTodo } from '../todos.js'

let api

before(async () => {
  api = await startApi()
})

after(async () => {
  await api.close()
})

const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/

describe('toIsoDate', () => {
  test('stamps a SQLite datetime as UTC', () => {
    assert.equal(toIsoDate('2026-08-26 08:55:09'), '2026-08-26T08:55:09Z')
  })

  test('keeps fractional seconds', () => {
    assert.equal(toIsoDate('2026-08-26 08:55:09.123'), '2026-08-26T08:55:09.123Z')
  })

  test('reads back as the same instant it was stored at', () => {
    assert.equal(new Date(toIsoDate('2026-08-26 08:55:09')).toISOString(), '2026-08-26T08:55:09.000Z')
  })

  for (const already of ['2026-08-26T08:55:09Z', '2026-08-26T08:55:09+02:00', '', 'not a date']) {
    test(`passes ${JSON.stringify(already)} through untouched`, () => {
      assert.equal(toIsoDate(already), already)
    })
  }
})

describe('toTodo', () => {
  test('normalises created_at', () => {
    const todo = toTodo({ id: 1, title: 't', completed: 0, created_at: '2026-08-26 08:55:09' })

    assert.equal(todo.createdAt, '2026-08-26T08:55:09Z')
  })
})

describe('createdAt over HTTP', () => {
  test('POST returns a parseable UTC timestamp', async () => {
    const before = Date.now() - 1000
    const res = await api.request('POST', '/api/todos', { body: { title: 'timestamped' } })
    const after = Date.now() + 1000

    assert.match(res.body.createdAt, ISO_UTC)

    // The real check: parsed as an absolute instant, it lands in the window the
    // request actually happened in. Reading the old format as local time put it
    // hours out for anyone not on UTC.
    const parsed = Date.parse(res.body.createdAt)
    assert.ok(Number.isFinite(parsed), `${res.body.createdAt} did not parse`)
    assert.ok(parsed >= before && parsed <= after, `${res.body.createdAt} is outside the request window`)
  })

  test('GET and PATCH report the same timestamp as POST', async () => {
    const created = await api.seed('consistent')

    const listed = await api.request('GET', '/api/todos')
    assert.equal(listed.body.find((todo) => todo.id === created.id).createdAt, created.createdAt)

    const patched = await api.request('PATCH', `/api/todos/${created.id}`, { body: { completed: true } })
    assert.equal(patched.body.createdAt, created.createdAt)

    assert.match(created.createdAt, ISO_UTC)
  })
})
