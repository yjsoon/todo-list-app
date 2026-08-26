import { useCallback, useEffect, useRef, useState } from 'react'

import * as api from './api.js'

/** Owns the todo list and keeps it in step with the server. */
export function useTodos() {
  const [todos, setTodos] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  // Refetches overlap, and responses can land out of order, so only the newest
  // ticket is allowed to write state.
  const seq = useRef(0)

  // `keepError` is for refetching after a failed mutation: the list needs to
  // catch up, but the message explaining what went wrong has to survive it.
  const refresh = useCallback(async (keepError = false) => {
    const ticket = ++seq.current
    try {
      const next = await api.fetchTodos()
      if (ticket === seq.current) {
        setTodos(next)
        if (!keepError) setError(null)
      }
    } catch (err) {
      if (ticket === seq.current && !keepError) setError(err.message)
    } finally {
      if (ticket === seq.current) setLoading(false)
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
        return true
      } catch (err) {
        // A failed mutation is exactly when the client is least sure what the
        // database holds — clearing completed can half-succeed — so refetch.
        setError(err.message)
        await refresh(true)
        return false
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
    clearCompleted: () =>
      run(() => api.clearCompleted(todos.filter((todo) => todo.completed).map((todo) => todo.id))),
  }
}
