// The functional core: no server, no database.
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'

import { parseTitle, parseUpdate, toTodo } from '../todos.js'

describe('parseTitle', () => {
  test('accepts and trims a usable title', () => {
    assert.deepEqual(parseTitle('  buy milk  '), { ok: true, title: 'buy milk' })
  })

  test('accepts exactly 200 characters', () => {
    assert.equal(parseTitle('a'.repeat(200)).ok, true)
  })

  test('rejects 201 characters', () => {
    assert.deepEqual(parseTitle('a'.repeat(201)), {
      ok: false,
      error: 'Title must be 200 characters or fewer',
    })
  })

  test('measures length after trimming', () => {
    assert.equal(parseTitle(`  ${'a'.repeat(200)}  `).ok, true)
  })

  for (const raw of ['', '   ', '\t\n', undefined, null, 0, 42, true, {}, ['a']]) {
    test(`rejects ${JSON.stringify(raw) ?? String(raw)}`, () => {
      assert.deepEqual(parseTitle(raw), { ok: false, error: 'Title is required' })
    })
  }
})

describe('parseUpdate', () => {
  const existing = { id: 1, title: 'original', completed: false, createdAt: '2024-01-01T00:00:00Z' }

  test('404s when the todo is missing', () => {
    for (const missing of [null, undefined]) {
      assert.deepEqual(parseUpdate({ title: 'x' }, missing), {
        ok: false,
        status: 404,
        error: 'Todo not found',
      })
    }
  })

  test('an empty patch keeps the current values', () => {
    assert.deepEqual(parseUpdate({}, existing), {
      ok: true,
      next: { title: 'original', completed: false },
    })
  })

  test('applies a trimmed title', () => {
    assert.deepEqual(parseUpdate({ title: '  renamed  ' }, existing), {
      ok: true,
      next: { title: 'renamed', completed: false },
    })
  })

  test('applies completed', () => {
    assert.deepEqual(parseUpdate({ completed: true }, existing), {
      ok: true,
      next: { title: 'original', completed: true },
    })
  })

  test('applies both fields', () => {
    assert.deepEqual(parseUpdate({ title: 'both', completed: true }, existing), {
      ok: true,
      next: { title: 'both', completed: true },
    })
  })

  test('keeps an existing completed flag it was not asked to change', () => {
    const done = { ...existing, completed: true }
    assert.deepEqual(parseUpdate({ title: 'renamed' }, done), {
      ok: true,
      next: { title: 'renamed', completed: true },
    })
  })

  test('surfaces the title error with a 400', () => {
    assert.deepEqual(parseUpdate({ title: '  ' }, existing), {
      ok: false,
      status: 400,
      error: 'Title is required',
    })
  })

  for (const completed of ['true', 1, 0, null, [], {}]) {
    test(`rejects completed: ${JSON.stringify(completed)}`, () => {
      assert.deepEqual(parseUpdate({ completed }, existing), {
        ok: false,
        status: 400,
        error: 'Completed must be a boolean',
      })
    })
  }

  test('validates the title before completed', () => {
    assert.equal(parseUpdate({ title: '', completed: 'nope' }, existing).error, 'Title is required')
  })

  test('ignores unknown fields', () => {
    assert.deepEqual(parseUpdate({ id: 99, nonsense: true }, existing), {
      ok: true,
      next: { title: 'original', completed: false },
    })
  })

  test('does not mutate the existing todo', () => {
    const original = { ...existing }
    parseUpdate({ title: 'renamed', completed: true }, existing)
    assert.deepEqual(existing, original)
  })
})

describe('toTodo', () => {
  test('maps a row to the exposed shape', () => {
    const todo = toTodo({ id: 7, title: 'row', completed: 0, created_at: '2024-01-01 00:00:00' })

    assert.deepEqual(Object.keys(todo).sort(), ['completed', 'createdAt', 'id', 'title'])
    assert.equal(todo.id, 7)
    assert.equal(todo.title, 'row')
  })

  test('turns the completed integer into a boolean', () => {
    assert.equal(toTodo({ completed: 0 }).completed, false)
    assert.equal(toTodo({ completed: 1 }).completed, true)
  })
})
