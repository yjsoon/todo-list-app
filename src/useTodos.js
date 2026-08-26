import { useCallback, useEffect, useRef, useState } from 'react'

import * as api from './api.js'

/** How long a deleted todo can be brought back. */
const UNDO_WINDOW_MS = 8000

/** Owns the todo list and keeps it in step with the server. */
export function useTodos() {
  const [todos, setTodos] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [undoable, setUndoable] = useState(null)
  // Refetches overlap, and responses can land out of order, so only the newest
  // ticket is allowed to write state. (Only that -- an unmounted component
  // still has the newest ticket, so this is not an unmount guard.)
  const seq = useRef(0)
  // The same failure twice running is the same string, which React bails out
  // of re-rendering -- and a live region with no DOM change announces nothing.
  // The counter gives every failure its own identity.
  const errorSeq = useRef(0)
  // Same reason: deleting two tasks in a row produces the same sentence twice.
  const undoSeq = useRef(0)

  const fail = useCallback((message) => setError({ message, seq: ++errorSeq.current }), [])

  // `keepError` is for refetching after a failed mutation: the list needs to
  // catch up, but the message explaining what went wrong has to survive it.
  const refresh = useCallback(
    async (keepError = false) => {
      const ticket = ++seq.current
      try {
        const next = await api.fetchTodos()
        if (ticket === seq.current) {
          setTodos(next)
          if (!keepError) setError(null)
        }
      } catch (err) {
        if (ticket === seq.current && !keepError) fail(err.message)
      } finally {
        if (ticket === seq.current) setLoading(false)
      }
    },
    [fail],
  )

  useEffect(() => {
    // Loading the list is exactly the external synchronisation an effect is for.
    // oxlint-disable-next-line react/set-state-in-effect
    refresh()
  }, [refresh])

  useEffect(() => {
    if (!undoable) return
    const timer = setTimeout(() => setUndoable(null), UNDO_WINDOW_MS)
    return () => clearTimeout(timer)
  }, [undoable])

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
        // database holds -- clearing completed can half-succeed -- so refetch.
        fail(err.message)
        await refresh(true)
        return false
      }
    },
    [refresh, fail],
  )

  const setUndo = (removed) => setUndoable(removed.length ? { todos: removed, seq: ++undoSeq.current } : null)

  // Accumulate: deleting a second task within the window must not silently
  // throw away the first task's only route back.
  const offerUndo = (removed) =>
    setUndoable((current) => ({
      todos: current ? [...removed, ...current.todos] : removed,
      seq: ++undoSeq.current,
    }))

  const remove = async (todo) => {
    if (await run(() => api.removeTodo(todo.id))) offerUndo([todo])
  }

  const clearCompleted = async () => {
    const done = todos.filter((todo) => todo.completed)
    if (!done.length) return
    if (await run(() => api.clearCompleted(done.map((todo) => todo.id)))) offerUndo(done)
  }

  // Not written through `run`: the offer is the only copy of these todos, so it
  // has to outlive a failure rather than being cleared before the work starts.
  const undo = async () => {
    if (!undoable) return
    const { todos: removed } = undoable

    try {
      await api.restoreTodos(removed)
      setUndoable(null)
      setError(null)
      await refresh()
    } catch (err) {
      fail(err.message)
      // Keep exactly what did not make it back, so a retry cannot duplicate
      // the ones that did.
      setUndo(err.failed ?? removed)
      await refresh(true)
    }
  }

  return {
    todos,
    loading,
    error,
    undoable,
    undo,
    add: (title) => run(() => api.addTodo(title)),
    toggle: (todo) => run(() => api.patchTodo(todo.id, { completed: !todo.completed })),
    rename: (todo, title) => run(() => api.patchTodo(todo.id, { title })),
    remove,
    clearCompleted,
  }
}
