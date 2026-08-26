// Thin wrapper over the todo API. Throws on failure so callers can surface it.
async function request(url, options) {
  const response = await fetch(url, options)

  if (!response.ok) {
    const body = await response.json().catch(() => null)
    const error = new Error(body?.error ?? `Request failed (${response.status})`)
    error.status = response.status
    throw error
  }

  return response.status === 204 ? null : response.json()
}

const json = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export const fetchTodos = () => request('/api/todos')
export const addTodo = (title) => request('/api/todos', json('POST', { title }))
export const patchTodo = (id, patch) => request(`/api/todos/${id}`, json('PATCH', patch))
export const removeTodo = (id) => request(`/api/todos/${id}`, { method: 'DELETE' })
// There is no collection-level delete: each todo goes by its own id so a single
// stray request cannot wipe the list. That makes the clear a batch, so it can
// half-succeed — settle them all rather than abandoning the rest at the first
// rejection, and treat a row someone else already deleted as the outcome we
// wanted rather than as a failure.
export const clearCompleted = async (ids) => {
  const results = await Promise.allSettled(ids.map(removeTodo))
  const failure = results.find((result) => result.status === 'rejected' && result.reason?.status !== 404)
  if (failure) throw failure.reason
}

// Undo re-creates rather than resurrects: there is no soft delete, and create
// does not take an id, so a restored todo is a new row. Oldest first, because
// the list reads newest first and ids ascend -- that puts them back in the
// order they were in.
// Keeps going after a failure rather than abandoning the rest: the caller has
// the only copy of these todos, so every one that can come back should. The
// ones that could not are attached to the error, so the offer can survive and
// be retried without duplicating the ones that made it.
export const restoreTodos = async (todos) => {
  const failed = []

  for (const todo of [...todos].reverse()) {
    try {
      const created = await addTodo(todo.title)
      // The row is back either way. A flag that did not stick is a wrong
      // checkbox, not a lost task, so it must not count as a failed restore --
      // retrying one would create the task a second time.
      if (todo.completed) await patchTodo(created.id, { completed: true }).catch(() => {})
    } catch {
      failed.push(todo)
    }
  }

  if (failed.length) {
    const error = new Error(`Could not bring back ${failed.length} of ${todos.length}`)
    error.failed = failed
    throw error
  }
}
