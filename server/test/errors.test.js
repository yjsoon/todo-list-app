// Failures have to answer in JSON too: src/api.js reads `error` off the body
// and falls back to a bare status code when it cannot.
import assert from 'node:assert/strict'
import { after, before, describe, test } from 'node:test'

import { startApi } from './helpers.js'

let api

before(async () => {
  api = await startApi()
})

after(async () => {
  await api.close()
})

const isJson = (res) => (res.headers.get('content-type') ?? '').includes('application/json')

describe('malformed JSON', () => {
  test('is a JSON 400, not an HTML error page', async () => {
    const res = await api.request('POST', '/api/todos', { raw: '{"title": ' })

    assert.equal(res.status, 400)
    assert.ok(isJson(res), `expected JSON, got ${res.headers.get('content-type')}`)
    assert.deepEqual(res.body, { error: 'Invalid JSON body' })
  })

  test('never leaks a stack trace or a server path', async () => {
    const res = await api.request('POST', '/api/todos', { raw: '{bad' })
    const text = JSON.stringify(res.body)

    assert.doesNotMatch(text, /node_modules|SyntaxError|\bat \w+ \(/)
  })

  test('is reported on PATCH as well', async () => {
    const todo = await api.seed('patch me')
    const res = await api.request('PATCH', `/api/todos/${todo.id}`, { raw: 'not json' })

    assert.equal(res.status, 400)
    assert.deepEqual(res.body, { error: 'Invalid JSON body' })
  })
})

describe('oversized body', () => {
  test('is a JSON 413', async () => {
    const res = await api.request('POST', '/api/todos', {
      raw: JSON.stringify({ title: 'x', pad: 'y'.repeat(200_000) }),
    })

    assert.equal(res.status, 413)
    assert.ok(isJson(res), `expected JSON, got ${res.headers.get('content-type')}`)
    assert.deepEqual(res.body, { error: 'Request body is too large' })
  })
})

describe('unknown API routes', () => {
  for (const [method, path] of [
    ['GET', '/api/nope'],
    ['GET', '/api/todos/1/subtasks'],
    ['POST', '/api/todos/1'],
    ['PUT', '/api/todos/1'],
  ]) {
    test(`${method} ${path} is a JSON 404`, async () => {
      const res = await api.request(method, path)

      assert.equal(res.status, 404)
      assert.ok(isJson(res), `expected JSON, got ${res.headers.get('content-type')}`)
      assert.deepEqual(res.body, { error: 'Not found' })
    })
  }

  test('the known routes still work', async () => {
    const res = await api.request('GET', '/api/todos')

    assert.equal(res.status, 200)
    assert.ok(Array.isArray(res.body))
  })
})
