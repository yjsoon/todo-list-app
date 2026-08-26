// Thin wrapper over the todo API. Throws on failure so callers can surface it.
async function request(url, options) {
  const response = await fetch(url, options)

  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    const error = new Error(body.error ?? `Request failed (${response.status})`)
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
