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

describe('GET /api/todos', () => {
  test('starts empty', async () => {
    const res = await api.request('GET', '/api/todos')

    assert.equal(res.status, 200)
    assert.deepEqual(res.body, [])
  })

  test('returns every todo in the exposed shape', async () => {
    const created = await api.seed('walk the dog')
    const res = await api.request('GET', '/api/todos')

    assert.equal(res.status, 200)
    assert.equal(res.body.length, 1)
    assert.deepEqual(Object.keys(res.body[0]).sort(), ['completed', 'createdAt', 'id', 'title'])
    assert.deepEqual(res.body[0], created)

    await api.request('DELETE', `/api/todos/${created.id}`)
  })

  test('lists active todos first, newest to oldest within each group', async () => {
    const first = await api.seed('first')
    const second = await api.seed('second')
    const third = await api.seed('third')
    await api.request('PATCH', `/api/todos/${second.id}`, { body: { completed: true } })

    const res = await api.request('GET', '/api/todos')

    assert.deepEqual(
      res.body.map((todo) => todo.title),
      ['third', 'first', 'second'],
    )

    for (const todo of [first, second, third]) {
      await api.request('DELETE', `/api/todos/${todo.id}`)
    }
  })
})

describe('POST /api/todos', () => {
  test('creates a todo and returns 201 with the stored row', async () => {
    const res = await api.request('POST', '/api/todos', { body: { title: 'buy milk' } })

    assert.equal(res.status, 201)
    assert.equal(res.body.title, 'buy milk')
    assert.equal(res.body.completed, false)
    assert.ok(Number.isInteger(res.body.id) && res.body.id > 0)
    assert.equal(typeof res.body.createdAt, 'string')
    assert.notEqual(res.body.createdAt, '')

    await api.request('DELETE', `/api/todos/${res.body.id}`)
  })

  test('trims surrounding whitespace from the title', async () => {
    const res = await api.request('POST', '/api/todos', { body: { title: '  padded  ' } })

    assert.equal(res.status, 201)
    assert.equal(res.body.title, 'padded')

    await api.request('DELETE', `/api/todos/${res.body.id}`)
  })

  test('accepts a title of exactly 200 characters', async () => {
    const title = 'a'.repeat(200)
    const res = await api.request('POST', '/api/todos', { body: { title } })

    assert.equal(res.status, 201)
    assert.equal(res.body.title, title)

    await api.request('DELETE', `/api/todos/${res.body.id}`)
  })

  test('rejects a title of 201 characters', async () => {
    const res = await api.request('POST', '/api/todos', { body: { title: 'a'.repeat(201) } })

    assert.equal(res.status, 400)
    assert.deepEqual(res.body, { error: 'Title must be 200 characters or fewer' })
  })

  for (const [name, body] of [
    ['a missing title', {}],
    ['an empty title', { title: '' }],
    ['a whitespace-only title', { title: '   ' }],
    ['a null title', { title: null }],
    ['a non-string title', { title: 42 }],
  ]) {
    test(`rejects ${name}`, async () => {
      const res = await api.request('POST', '/api/todos', { body })

      assert.equal(res.status, 400)
      assert.deepEqual(res.body, { error: 'Title is required' })
    })
  }

  test('rejects a request with no body at all', async () => {
    const res = await api.request('POST', '/api/todos')

    assert.equal(res.status, 400)
    assert.deepEqual(res.body, { error: 'Title is required' })
  })

  test('rejects a body that is not an object', async () => {
    const res = await api.request('POST', '/api/todos', { body: ['buy milk'] })

    assert.equal(res.status, 400)
    assert.deepEqual(res.body, { error: 'Title is required' })
  })

  test('rejects a malformed JSON body', async () => {
    const res = await api.request('POST', '/api/todos', { raw: '{"title": ' })

    assert.equal(res.status, 400)
  })

  test('does not create a todo when validation fails', async () => {
    await api.request('POST', '/api/todos', { body: { title: '  ' } })
    const res = await api.request('GET', '/api/todos')

    assert.deepEqual(res.body, [])
  })
})

describe('PATCH /api/todos/:id', () => {
  test('renames a todo without touching completed', async () => {
    const todo = await api.seed('old name', { completed: true })
    const res = await api.request('PATCH', `/api/todos/${todo.id}`, { body: { title: 'new name' } })

    assert.equal(res.status, 200)
    assert.equal(res.body.title, 'new name')
    assert.equal(res.body.completed, true)
    assert.equal(res.body.id, todo.id)
    assert.equal(res.body.createdAt, todo.createdAt)

    await api.request('DELETE', `/api/todos/${todo.id}`)
  })

  test('toggles completed without touching the title', async () => {
    const todo = await api.seed('keep me')

    const done = await api.request('PATCH', `/api/todos/${todo.id}`, { body: { completed: true } })
    assert.equal(done.status, 200)
    assert.equal(done.body.completed, true)
    assert.equal(done.body.title, 'keep me')

    const undone = await api.request('PATCH', `/api/todos/${todo.id}`, { body: { completed: false } })
    assert.equal(undone.body.completed, false)

    await api.request('DELETE', `/api/todos/${todo.id}`)
  })

  test('updates both fields at once', async () => {
    const todo = await api.seed('before')
    const res = await api.request('PATCH', `/api/todos/${todo.id}`, {
      body: { title: 'after', completed: true },
    })

    assert.equal(res.status, 200)
    assert.equal(res.body.title, 'after')
    assert.equal(res.body.completed, true)

    await api.request('DELETE', `/api/todos/${todo.id}`)
  })

  test('trims a renamed title', async () => {
    const todo = await api.seed('before')
    const res = await api.request('PATCH', `/api/todos/${todo.id}`, { body: { title: '  after  ' } })

    assert.equal(res.body.title, 'after')

    await api.request('DELETE', `/api/todos/${todo.id}`)
  })

  test('persists the change', async () => {
    const todo = await api.seed('persist me')
    await api.request('PATCH', `/api/todos/${todo.id}`, { body: { completed: true } })

    const list = await api.request('GET', '/api/todos')
    assert.equal(list.body.find((row) => row.id === todo.id).completed, true)

    await api.request('DELETE', `/api/todos/${todo.id}`)
  })

  test('an empty patch leaves the todo untouched', async () => {
    const todo = await api.seed('unchanged')
    const res = await api.request('PATCH', `/api/todos/${todo.id}`, { body: {} })

    assert.equal(res.status, 200)
    assert.deepEqual(res.body, todo)

    await api.request('DELETE', `/api/todos/${todo.id}`)
  })

  test('ignores unknown fields', async () => {
    const todo = await api.seed('untouched')
    const res = await api.request('PATCH', `/api/todos/${todo.id}`, {
      body: { id: 999, createdAt: 'nope', nonsense: true },
    })

    assert.equal(res.status, 200)
    assert.deepEqual(res.body, todo)

    await api.request('DELETE', `/api/todos/${todo.id}`)
  })

  test('rejects an invalid title', async () => {
    const todo = await api.seed('still here')
    const res = await api.request('PATCH', `/api/todos/${todo.id}`, { body: { title: '   ' } })

    assert.equal(res.status, 400)
    assert.deepEqual(res.body, { error: 'Title is required' })

    const after = await api.request('GET', '/api/todos')
    assert.equal(after.body.find((row) => row.id === todo.id).title, 'still here')

    await api.request('DELETE', `/api/todos/${todo.id}`)
  })

  test('rejects an over-long title', async () => {
    const todo = await api.seed('short')
    const res = await api.request('PATCH', `/api/todos/${todo.id}`, { body: { title: 'a'.repeat(201) } })

    assert.equal(res.status, 400)
    assert.deepEqual(res.body, { error: 'Title must be 200 characters or fewer' })

    await api.request('DELETE', `/api/todos/${todo.id}`)
  })

  for (const value of ['yes', 1, null, ['true']]) {
    test(`rejects completed: ${JSON.stringify(value)}`, async () => {
      const todo = await api.seed('boolean police')
      const res = await api.request('PATCH', `/api/todos/${todo.id}`, { body: { completed: value } })

      assert.equal(res.status, 400)
      assert.deepEqual(res.body, { error: 'Completed must be a boolean' })

      await api.request('DELETE', `/api/todos/${todo.id}`)
    })
  }

  test('404s for a todo that does not exist', async () => {
    const res = await api.request('PATCH', '/api/todos/424242', { body: { completed: true } })

    assert.equal(res.status, 404)
    assert.deepEqual(res.body, { error: 'Todo not found' })
  })

  test('validates the id before the body', async () => {
    const res = await api.request('PATCH', '/api/todos/nope', { body: { completed: 'not a boolean' } })

    assert.equal(res.status, 400)
    assert.deepEqual(res.body, { error: 'Invalid id' })
  })

  for (const id of ['nope', '0', '-1', '1.5', 'NaN', 'Infinity']) {
    test(`rejects id "${id}"`, async () => {
      const res = await api.request('PATCH', `/api/todos/${id}`, { body: { completed: true } })

      assert.equal(res.status, 400)
      assert.deepEqual(res.body, { error: 'Invalid id' })
    })
  }

  test('treats a request with no body as an empty patch', async () => {
    const todo = await api.seed('bodyless')
    const res = await api.request('PATCH', `/api/todos/${todo.id}`)

    assert.equal(res.status, 200)
    assert.deepEqual(res.body, todo)

    await api.request('DELETE', `/api/todos/${todo.id}`)
  })
})

describe('DELETE /api/todos/:id', () => {
  test('deletes a todo and returns 204 with no body', async () => {
    const todo = await api.seed('delete me')
    const res = await api.request('DELETE', `/api/todos/${todo.id}`)

    assert.equal(res.status, 204)
    assert.equal(res.body, '')

    const list = await api.request('GET', '/api/todos')
    assert.deepEqual(list.body, [])
  })

  test('404s on a second delete', async () => {
    const todo = await api.seed('delete me twice')

    assert.equal((await api.request('DELETE', `/api/todos/${todo.id}`)).status, 204)

    const res = await api.request('DELETE', `/api/todos/${todo.id}`)
    assert.equal(res.status, 404)
    assert.deepEqual(res.body, { error: 'Todo not found' })
  })

  test('404s for a todo that never existed', async () => {
    const res = await api.request('DELETE', '/api/todos/424242')

    assert.equal(res.status, 404)
    assert.deepEqual(res.body, { error: 'Todo not found' })
  })

  test('rejects an invalid id', async () => {
    const res = await api.request('DELETE', '/api/todos/nope')

    assert.equal(res.status, 400)
    assert.deepEqual(res.body, { error: 'Invalid id' })
  })

  test('leaves the other todos alone', async () => {
    const keep = await api.seed('keep')
    const drop = await api.seed('drop')

    await api.request('DELETE', `/api/todos/${drop.id}`)

    const list = await api.request('GET', '/api/todos')
    assert.deepEqual(
      list.body.map((todo) => todo.title),
      ['keep'],
    )

    await api.request('DELETE', `/api/todos/${keep.id}`)
  })
})

describe('DELETE /api/todos', () => {
  test('reports zero when nothing is completed', async () => {
    const todo = await api.seed('active')
    const res = await api.request('DELETE', '/api/todos')

    assert.equal(res.status, 200)
    assert.deepEqual(res.body, { deleted: 0 })

    await api.request('DELETE', `/api/todos/${todo.id}`)
  })

  test('deletes only the completed todos and reports the count', async () => {
    const active = await api.seed('still going')
    await api.seed('done one', { completed: true })
    await api.seed('done two', { completed: true })

    const res = await api.request('DELETE', '/api/todos')

    assert.equal(res.status, 200)
    assert.deepEqual(res.body, { deleted: 2 })

    const list = await api.request('GET', '/api/todos')
    assert.deepEqual(
      list.body.map((todo) => todo.title),
      ['still going'],
    )

    await api.request('DELETE', `/api/todos/${active.id}`)
  })

  test('is a no-op on an empty list', async () => {
    const res = await api.request('DELETE', '/api/todos')

    assert.equal(res.status, 200)
    assert.deepEqual(res.body, { deleted: 0 })
  })
})
