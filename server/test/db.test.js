// The storage layer, driven directly against a throwaway database file.
import assert from 'node:assert/strict'
import { after, before, describe, test } from 'node:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

let dir
let db

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'todos-db-test-'))
  process.env.DB_PATH = join(dir, 'todos.db')
  db = await import('../db.js')
})

after(() => {
  rmSync(dir, { recursive: true, force: true })
})

const reset = () => {
  for (const todo of db.listTodos()) db.deleteTodo(todo.id)
}

describe('createTodo', () => {
  test('stores a todo and hands back the row', () => {
    reset()
    const todo = db.createTodo('write it down')

    assert.ok(Number.isInteger(todo.id) && todo.id > 0)
    assert.equal(todo.title, 'write it down')
    assert.equal(todo.completed, false)
    assert.equal(typeof todo.createdAt, 'string')
  })

  test('hands out a fresh id each time', () => {
    reset()
    assert.notEqual(db.createTodo('one').id, db.createTodo('two').id)
  })
})

describe('findTodo', () => {
  test('finds a stored todo', () => {
    reset()
    const created = db.createTodo('find me')
    assert.deepEqual(db.findTodo(created.id), created)
  })

  test('returns null for an unknown id', () => {
    reset()
    assert.equal(db.findTodo(424242), null)
  })
})

describe('listTodos', () => {
  test('is empty to begin with', () => {
    reset()
    assert.deepEqual(db.listTodos(), [])
  })

  test('sorts active first, then newest to oldest', () => {
    reset()
    const first = db.createTodo('first')
    db.createTodo('second')
    db.createTodo('third')
    db.updateTodo(first.id, { title: 'first', completed: true })

    assert.deepEqual(
      db.listTodos().map((todo) => todo.title),
      ['third', 'second', 'first'],
    )
  })
})

describe('updateTodo', () => {
  test('writes both fields and returns the new row', () => {
    reset()
    const created = db.createTodo('before')
    const updated = db.updateTodo(created.id, { title: 'after', completed: true })

    assert.equal(updated.title, 'after')
    assert.equal(updated.completed, true)
    assert.deepEqual(db.findTodo(created.id), updated)
  })

  test('returns null when the row is gone', () => {
    reset()
    assert.equal(db.updateTodo(424242, { title: 'ghost', completed: false }), null)
  })
})

describe('deleteTodo', () => {
  test('reports true when a row went away', () => {
    reset()
    const created = db.createTodo('goodbye')

    assert.equal(db.deleteTodo(created.id), true)
    assert.equal(db.findTodo(created.id), null)
  })

  test('reports false for an unknown id', () => {
    reset()
    assert.equal(db.deleteTodo(424242), false)
  })
})

describe('clearCompleted', () => {
  test('removes only completed rows and counts them', () => {
    reset()
    const active = db.createTodo('active')
    const doneOne = db.createTodo('done one')
    const doneTwo = db.createTodo('done two')
    db.updateTodo(doneOne.id, { title: 'done one', completed: true })
    db.updateTodo(doneTwo.id, { title: 'done two', completed: true })

    assert.equal(db.clearCompleted(), 2)
    assert.deepEqual(db.listTodos().map((todo) => todo.id), [active.id])
  })

  test('counts zero when nothing is completed', () => {
    reset()
    db.createTodo('active')
    assert.equal(db.clearCompleted(), 0)
  })
})
