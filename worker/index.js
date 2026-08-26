// HTTP shell: routing and IO only. Validation lives in todos.js, storage in db.js.
import { Hono } from 'hono'

import { clearCompleted, createTodo, deleteTodo, findTodo, listTodos, updateTodo } from './db.js'
import { parseTitle, parseUpdate } from './todos.js'

const app = new Hono()

const parseId = (raw) => {
  const id = Number(raw)
  return Number.isInteger(id) && id > 0 ? id : null
}

// A body that is missing, malformed, or not a JSON object (`null`, `42`, `"a"`)
// is normalised to `{}` here so the core can assume a plain object.
const readJson = async (c) => {
  const body = await c.req.json().catch(() => null)
  return body && typeof body === 'object' ? body : {}
}

app.get('/api/todos', async (c) => c.json(await listTodos(c.env.DB)))

app.post('/api/todos', async (c) => {
  const parsed = parseTitle((await readJson(c))?.title)
  if (!parsed.ok) return c.json({ error: parsed.error }, 400)
  return c.json(await createTodo(c.env.DB, parsed.title), 201)
})

app.patch('/api/todos/:id', async (c) => {
  const id = parseId(c.req.param('id'))
  if (!id) return c.json({ error: 'Invalid id' }, 400)

  const parsed = parseUpdate(await readJson(c), await findTodo(c.env.DB, id))
  if (!parsed.ok) return c.json({ error: parsed.error }, parsed.status)

  return c.json(await updateTodo(c.env.DB, id, parsed.next))
})

app.delete('/api/todos/:id', async (c) => {
  const id = parseId(c.req.param('id'))
  if (!id) return c.json({ error: 'Invalid id' }, 400)
  if (!(await deleteTodo(c.env.DB, id))) return c.json({ error: 'Todo not found' }, 404)
  return c.body(null, 204)
})

app.delete('/api/todos', async (c) => c.json({ deleted: await clearCompleted(c.env.DB) }))

export default app
