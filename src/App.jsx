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

export default function App() {
  const { todos, loading, error, add, toggle, rename, remove, clearCompleted } = useTodos()
  const [title, setTitle] = useState('')
  const [filter, setFilter] = useState('all')

  const visible = useMemo(() => todos.filter(FILTERS[filter]), [todos, filter])
  const remaining = todos.filter((todo) => !todo.completed).length
  const finished = todos.length - remaining

  const submit = async (event) => {
    event.preventDefault()
    if (!title.trim()) return
    // Only drop what was typed once the server has actually taken it.
    if (await add(title)) setTitle('')
  }

  const confirmClear = () => {
    if (window.confirm(`Clear ${finished} completed ${finished === 1 ? 'task' : 'tasks'}?`)) clearCompleted()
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
        <button type="submit" disabled={!title.trim()}>
          Add
        </button>
      </form>

      {/* Mounted even when empty: a live region only announces changes to a
          region that was already in the DOM. */}
      <div role="alert">{error && <p className="notice notice--error">{error}</p>}</div>

      <div className="filters">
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

      <div aria-live="polite">
        {loading ? (
          <p className="notice">Loading…</p>
        ) : visible.length === 0 ? (
          <p className="notice">{todos.length === 0 ? EMPTY.all : EMPTY[filter]}</p>
        ) : (
          <ul className="todos">
            {visible.map((todo) => (
              <TodoItem key={todo.id} todo={todo} onToggle={toggle} onRename={rename} onRemove={remove} />
            ))}
          </ul>
        )}
      </div>

      <footer className="app__footer">
        <span>
          {remaining} {remaining === 1 ? 'task' : 'tasks'} left
        </span>
        {finished > 0 && (
          <button type="button" className="link" onClick={confirmClear}>
            Clear {finished} completed
          </button>
        )}
      </footer>
    </main>
  )
}
