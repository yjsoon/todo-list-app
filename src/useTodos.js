import { useCallback, useEffect, useState } from 'react'

import * as api from './api.js'

/** Owns the todo list and keeps it in step with the server. */
export function useTodos() {
  const [todos, setTodos] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const refresh = useCallback(async () => {
    try {
      setTodos(await api.fetchTodos())
      setError(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // Loading the list is exactly the external synchronisation an effect is for.
    // oxlint-disable-next-line react/set-state-in-effect
    refresh()
  }, [refresh])

  // Every mutation refetches: the list is small, so this keeps the client
  // honest about what the database actually holds.
  const run = useCallback(
    async (action) => {
      try {
        await action()
        setError(null)
        await refresh()
      } catch (err) {
        setError(err.message)
      }
    },
    [refresh],
  )

  return {
    todos,
    loading,
    error,
    add: (title) => run(() => api.addTodo(title)),
    toggle: (todo) => run(() => api.patchTodo(todo.id, { completed: !todo.completed })),
    rename: (todo, title) => run(() => api.patchTodo(todo.id, { title })),
    remove: (todo) => run(() => api.removeTodo(todo.id)),
    clearCompleted: () => run(() => api.clearCompleted()),
  }
}
