// Imperative shell: all SQLite access lives here. Functions take and return
// plain objects so callers never touch a statement or a row directly.
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

import { toTodo } from './todos.js'

const DB_PATH = process.env.DB_PATH ?? resolve(process.cwd(), 'data', 'todos.db')

mkdirSync(dirname(DB_PATH), { recursive: true })

const db = new DatabaseSync(DB_PATH)

db.exec(`
  CREATE TABLE IF NOT EXISTS todos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    completed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )
`)

const statements = {
  list: db.prepare('SELECT * FROM todos ORDER BY completed ASC, id DESC'),
  find: db.prepare('SELECT * FROM todos WHERE id = ?'),
  insert: db.prepare('INSERT INTO todos (title) VALUES (?) RETURNING *'),
  update: db.prepare('UPDATE todos SET title = ?, completed = ? WHERE id = ? RETURNING *'),
  remove: db.prepare('DELETE FROM todos WHERE id = ?'),
  clearCompleted: db.prepare('DELETE FROM todos WHERE completed = 1'),
}

export function listTodos() {
  return statements.list.all().map(toTodo)
}

export function findTodo(id) {
  const row = statements.find.get(id)
  return row ? toTodo(row) : null
}

export function createTodo(title) {
  return toTodo(statements.insert.get(title))
}

export function updateTodo(id, { title, completed }) {
  const row = statements.update.get(title, completed ? 1 : 0, id)
  return row ? toTodo(row) : null
}

export function deleteTodo(id) {
  return statements.remove.run(id).changes > 0
}

export function clearCompleted() {
  return statements.clearCompleted.run().changes
}

export { DB_PATH }
