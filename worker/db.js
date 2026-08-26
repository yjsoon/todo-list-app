// Imperative shell: all D1 access lives here. Every function takes the database
// binding, since a Worker has no module-level connection to hold on to.
import { toTodo } from './todos.js'

export async function listTodos(db) {
  const { results } = await db.prepare('SELECT * FROM todos ORDER BY completed ASC, id DESC').all()
  return results.map(toTodo)
}

export async function findTodo(db, id) {
  const row = await db.prepare('SELECT * FROM todos WHERE id = ?').bind(id).first()
  return row ? toTodo(row) : null
}

export async function createTodo(db, title) {
  const row = await db.prepare('INSERT INTO todos (title) VALUES (?) RETURNING *').bind(title).first()
  return toTodo(row)
}

export async function updateTodo(db, id, { title, completed }) {
  const row = await db
    .prepare('UPDATE todos SET title = ?, completed = ? WHERE id = ? RETURNING *')
    .bind(title, completed ? 1 : 0, id)
    .first()
  return row ? toTodo(row) : null
}

export async function deleteTodo(db, id) {
  const { meta } = await db.prepare('DELETE FROM todos WHERE id = ?').bind(id).run()
  return meta.changes > 0
}

export async function clearCompleted(db) {
  const { meta } = await db.prepare('DELETE FROM todos WHERE completed = 1').run()
  return meta.changes
}
