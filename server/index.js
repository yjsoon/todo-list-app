// HTTP shell: routing and IO only. Validation lives in todos.js, storage in db.js.
import express from 'express'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

import { clearCompleted, createTodo, deleteTodo, findTodo, listTodos, updateTodo, DB_PATH } from './db.js'
import { parseTitle, parseUpdate } from './todos.js'

const app = express()
const PORT = Number(process.env.PORT ?? 3001)

app.use(express.json())

// Number() would also accept "0x1", "1e0", "+1", "01" and " 1" as todo 1, so
// the path has to match the canonical decimal form before it is converted.
// The upper bound keeps the result an exact integer.
const parseId = (raw) => {
  if (!/^[1-9][0-9]*$/.test(raw)) return null
  const id = Number(raw)
  return id <= Number.MAX_SAFE_INTEGER ? id : null
}

app.get('/api/todos', (_req, res) => {
  res.json(listTodos())
})

app.post('/api/todos', (req, res) => {
  const parsed = parseTitle(req.body?.title)
  if (!parsed.ok) return res.status(400).json({ error: parsed.error })
  res.status(201).json(createTodo(parsed.title))
})

app.patch('/api/todos/:id', (req, res) => {
  const id = parseId(req.params.id)
  if (!id) return res.status(400).json({ error: 'Invalid id' })

  const parsed = parseUpdate(req.body ?? {}, findTodo(id))
  if (!parsed.ok) return res.status(parsed.status).json({ error: parsed.error })

  res.json(updateTodo(id, parsed.next))
})

app.delete('/api/todos/:id', (req, res) => {
  const id = parseId(req.params.id)
  if (!id) return res.status(400).json({ error: 'Invalid id' })
  if (!deleteTodo(id)) return res.status(404).json({ error: 'Todo not found' })
  res.status(204).end()
})

app.delete('/api/todos', (_req, res) => {
  res.json({ deleted: clearCompleted() })
})

// Only listen when started directly, so tests can import the app and bind their
// own ephemeral port.
const startedDirectly =
  process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (startedDirectly) {
  app.listen(PORT, () => {
    console.log(`API listening on http://localhost:${PORT} (database: ${DB_PATH})`)
  })
}

export { app }
