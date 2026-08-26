// HTTP shell: routing and IO only. Validation lives in todos.js, storage in db.js.
import express from 'express'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

import { clearCompleted, createTodo, deleteTodo, findTodo, listTodos, updateTodo, DB_PATH } from './db.js'
import { parseTitle, parseUpdate } from './todos.js'

const app = express()
const PORT = Number(process.env.PORT ?? 3001)

app.use(express.json())

const parseId = (raw) => {
  const id = Number(raw)
  return Number.isInteger(id) && id > 0 ? id : null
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
