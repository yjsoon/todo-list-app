// A todo has exactly one URL. Anything else is a 400, not a second way in.
import assert from 'node:assert/strict'
import { after, before, describe, test } from 'node:test'

import { startApi } from './helpers.js'

let api
let todo

before(async () => {
  api = await startApi()
  todo = await api.seed('the only one')
})

after(async () => {
  await api.close()
})

// Every one of these used to resolve to id 1 via Number().
const ALIASES = ['1.0', '1e0', '0x1', '+1', '01', '001', '%201', '1%20', '1.', '.1e1']

describe('non-canonical ids', () => {
  for (const alias of ALIASES) {
    test(`PATCH /api/todos/${alias} is rejected`, async () => {
      const res = await api.request('PATCH', `/api/todos/${alias}`, { body: { title: 'renamed' } })

      assert.equal(res.status, 400)
      assert.deepEqual(res.body, { error: 'Invalid id' })
    })

    test(`DELETE /api/todos/${alias} is rejected`, async () => {
      const res = await api.request('DELETE', `/api/todos/${alias}`)

      assert.equal(res.status, 400)
      assert.deepEqual(res.body, { error: 'Invalid id' })
    })
  }

  test('none of them reached the database', async () => {
    const res = await api.request('GET', '/api/todos')

    assert.deepEqual(
      res.body.map((row) => row.title),
      ['the only one'],
    )
  })
})

describe('ids beyond safe integer range', () => {
  for (const id of ['9007199254740993', '99999999999999999999']) {
    test(`rejects ${id} rather than rounding it`, async () => {
      const res = await api.request('PATCH', `/api/todos/${id}`, { body: { completed: true } })

      assert.equal(res.status, 400)
      assert.deepEqual(res.body, { error: 'Invalid id' })
    })
  }
})

describe('canonical ids still work', () => {
  test('PATCH reaches the todo', async () => {
    const res = await api.request('PATCH', `/api/todos/${todo.id}`, { body: { completed: true } })

    assert.equal(res.status, 200)
    assert.equal(res.body.id, todo.id)
  })

  test('a large but valid id still 404s rather than 400s', async () => {
    const res = await api.request('PATCH', '/api/todos/9007199254740991', { body: { completed: true } })

    assert.equal(res.status, 404)
    assert.deepEqual(res.body, { error: 'Todo not found' })
  })

  test('DELETE reaches the todo', async () => {
    const res = await api.request('DELETE', `/api/todos/${todo.id}`)

    assert.equal(res.status, 204)
  })
})
