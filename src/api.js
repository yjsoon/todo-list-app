// Thin wrapper over the todo API. Throws on failure so callers can surface it.
async function request(url, options) {
  const response = await fetch(url, options)

  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    throw new Error(body.error ?? `Request failed (${response.status})`)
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
export const clearCompleted = () => request('/api/todos', { method: 'DELETE' })
