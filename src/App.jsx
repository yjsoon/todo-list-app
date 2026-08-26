import { useMemo, useState } from 'react'

import { TodoItem } from './TodoItem.jsx'
import { useTodos } from './useTodos.js'
import './App.css'

const FILTERS = {
  all: () => true,
  active: (todo) => !todo.completed,
  done: (todo) => todo.completed,
}

const LABELS = { all: 'All', active: 'Active', done: 'Done' }

// Naming the filter matters when you cannot see which pill is highlighted.
const EMPTY = {
  all: 'Nothing here yet.',
  active: 'No active tasks.',
  done: 'No completed tasks.',
}

const plural = (count, noun) => `${count} ${count === 1 ? noun : `${noun}s`}`

export default function App() {
  const { todos, loading, error, undoable, undo, add, toggle, rename, remove, clearCompleted } = useTodos()
  const [title, setTitle] = useState('')
  const [filter, setFilter] = useState('all')
  const [adding, setAdding] = useState(false)

  const visible = useMemo(() => todos.filter(FILTERS[filter]), [todos, filter])
  const remaining = todos.filter((todo) => !todo.completed).length
  const finished = todos.length - remaining

  const submit = async (event) => {
    event.preventDefault()
    const submitted = title.trim()
    // Waiting for the round trip leaves a window the old synchronous clear
    // closed: without this guard, Enter twice inside it posts the task twice.
    if (!submitted || adding) return

    setAdding(true)
    const added = await add(submitted)
    setAdding(false)

    // Clear only what we actually sent. Anything typed while the request was
    // in flight belongs to the user, not to the response that just landed.
    if (added) setTitle((current) => (current === title ? '' : current))
  }

  const confirmClear = () => {
    if (window.confirm(`Clear ${plural(finished, 'completed task')}?`)) clearCompleted()
  }

  return (
    <main className="app">
      <header className="app__header">
        <h1>Todo</h1>
        <p className="app__subtitle">Saved to SQLite, so it survives a restart.</p>
      </header>

      <form className="composer" onSubmit={submit}>
        <input
          value={title}
          maxLength={200}
          placeholder="What needs doing?"
          onChange={(event) => setTitle(event.target.value)}
          aria-label="New task"
        />
        <button type="submit" disabled={!title.trim() || adding}>
          Add
        </button>
      </form>

      {/* Mounted even when empty: a live region only announces changes to a
          region that was already in the DOM. The key makes an identical
          second failure a real DOM change, so it is announced too. */}
      <div role="alert">
        {error && (
          <p key={error.seq} className="notice notice--error">
            {error.message}
          </p>
        )}
      </div>

      <div aria-live="polite">
        {undoable && (
          <p key={undoable.seq} className="notice notice--undo">
            <span>{plural(undoable.todos.length, 'task')} deleted.</span>
            <button type="button" className="link" onClick={undo}>
              Undo
            </button>
          </p>
        )}
      </div>

      <div className="filters" role="group" aria-label="Filter tasks">
        {Object.keys(FILTERS).map((key) => (
          <button
            key={key}
            type="button"
            className={filter === key ? 'is-active' : ''}
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
          >
            {LABELS[key]}
          </button>
        ))}
      </div>

      {/* Only authored status sentences belong in a live region. Wrapping the
          list itself announces the whole thing on load and on every add, while
          staying silent on deletes and toggles, which are attribute changes
          and removals that `aria-relevant` leaves out by default. */}
      <div aria-live="polite">
        {loading ? (
          <p className="notice">Loading…</p>
        ) : visible.length === 0 ? (
          <p className="notice">{todos.length === 0 ? EMPTY.all : EMPTY[filter]}</p>
        ) : (
          <p className="sr-only">{plural(visible.length, 'task')} shown</p>
        )}
      </div>

      {!loading && visible.length > 0 && (
        <ul className="todos">
          {visible.map((todo) => (
            <TodoItem key={todo.id} todo={todo} onToggle={toggle} onRename={rename} onRemove={remove} />
          ))}
        </ul>
      )}

      <footer className="app__footer">
        <span>{plural(remaining, 'task')} left</span>
        {finished > 0 && (
          <button type="button" className="link" onClick={confirmClear}>
            Clear {finished} completed
          </button>
        )}
      </footer>
    </main>
  )
}
