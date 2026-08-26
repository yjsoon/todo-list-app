import { useMemo, useState } from 'react'

import { TodoItem } from './TodoItem.jsx'
import { useTodos } from './useTodos.js'
import './App.css'

const FILTERS = {
  all: () => true,
  active: (todo) => !todo.completed,
  done: (todo) => todo.completed,
}

export default function App() {
  const { todos, loading, error, add, toggle, rename, remove, clearCompleted } = useTodos()
  const [title, setTitle] = useState('')
  const [filter, setFilter] = useState('all')

  const visible = useMemo(() => todos.filter(FILTERS[filter]), [todos, filter])
  const remaining = todos.filter((todo) => !todo.completed).length
  const finished = todos.length - remaining

  const submit = (event) => {
    event.preventDefault()
    if (!title.trim()) return
    add(title)
    setTitle('')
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

      {error && <p className="notice notice--error">{error}</p>}

      <nav className="filters">
        {Object.keys(FILTERS).map((key) => (
          <button
            key={key}
            type="button"
            className={filter === key ? 'is-active' : ''}
            onClick={() => setFilter(key)}
          >
            {key === 'all' ? 'All' : key === 'active' ? 'Active' : 'Done'}
          </button>
        ))}
      </nav>

      {loading ? (
        <p className="notice">Loading…</p>
      ) : visible.length === 0 ? (
        <p className="notice">{todos.length === 0 ? 'Nothing here yet.' : 'Nothing matches this filter.'}</p>
      ) : (
        <ul className="todos">
          {visible.map((todo) => (
            <TodoItem key={todo.id} todo={todo} onToggle={toggle} onRename={rename} onRemove={remove} />
          ))}
        </ul>
      )}

      <footer className="app__footer">
        <span>
          {remaining} {remaining === 1 ? 'task' : 'tasks'} left
        </span>
        {finished > 0 && (
          <button type="button" className="link" onClick={clearCompleted}>
            Clear {finished} completed
          </button>
        )}
      </footer>
    </main>
  )
}
