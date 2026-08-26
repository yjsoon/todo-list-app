// HTTP shell: routing and IO only. Validation lives in todos.js, storage in db.js.
import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'

import { createTodo, deleteTodo, findTodo, listTodos, updateTodo } from './db.js'
import { parseTitle, parseUpdate } from './todos.js'

const app = new Hono()

// Number() would also accept "0x1", "1e0", "+1", "01", "1." and " 1" as todo 1,
// so the path has to match the canonical decimal form before it is converted.
// The upper bound keeps the result an exact integer rather than a rounded one.
const parseId = (raw) => {
  if (!/^[1-9][0-9]*$/.test(raw)) return null
  const id = Number(raw)
  return id <= Number.MAX_SAFE_INTEGER ? id : null
}

// A body that cannot be parsed is its own error; one that parses to a non-object
// (null, 42, "a", true, []) becomes {} so the core keeps its "patch is an object" precondition.
const readJson = async (c) => {
  try {
    const body = await c.req.json()
    return body && typeof body === 'object' && !Array.isArray(body) ? body : {}
  } catch {
    throw new HTTPException(400, { message: 'Request body is not valid JSON' })
  }
}

// The binding only exists on deployed Workers, so local dev and tests run unlimited.
app.use('/api/*', async (c, next) => {
  const limiter = c.env?.API_RATE_LIMIT
  if (!limiter) return next()

  let allowed = true
  try {
    const { success } = await limiter.limit({ key: c.req.header('CF-Connecting-IP') ?? 'unknown' })
    allowed = success
  } catch (err) {
    // A limiter that is down must not take the whole API with it: this caps
    // abuse, it does not authorise anyone, so failing open is the lesser harm.
    console.error(err)
  }

  if (!allowed) return c.json({ error: 'Too many requests' }, 429)
  return next()
})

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

  // The row can be deleted between the lookup and the update, matching nothing.
  const updated = await updateTodo(c.env.DB, id, parsed.next)
  return updated ? c.json(updated) : c.json({ error: 'Todo not found' }, 404)
})

app.delete('/api/todos/:id', async (c) => {
  const id = parseId(c.req.param('id'))
  if (!id) return c.json({ error: 'Invalid id' }, 400)
  if (!(await deleteTodo(c.env.DB, id))) return c.json({ error: 'Todo not found' }, 404)
  return c.body(null, 204)
})

app.notFound((c) => c.json({ error: 'Not found' }, 404))

// Hono renders HTTPException as plain text by default; every failure here is JSON,
// and anything unexpected stays opaque to the caller.
app.onError((err, c) => {
  if (err instanceof HTTPException) return c.json({ error: err.message }, err.status)
  console.error(err)
  return c.json({ error: 'Internal server error' }, 500)
})

export default app
