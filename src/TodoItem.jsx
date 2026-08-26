import { useState } from 'react'

export function TodoItem({ todo, onToggle, onRename, onRemove }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(todo.title)

  const startEditing = () => {
    setDraft(todo.title)
    setEditing(true)
  }

  const commit = (event) => {
    event.preventDefault()
    const title = draft.trim()
    if (title && title !== todo.title) onRename(todo, title)
    setEditing(false)
  }

  return (
    <li className={`todo${todo.completed ? ' todo--done' : ''}`}>
      <input
        type="checkbox"
        className="todo__check"
        checked={todo.completed}
        onChange={() => onToggle(todo)}
        aria-label={`Mark "${todo.title}" as ${todo.completed ? 'not done' : 'done'}`}
      />

      {editing ? (
        <form className="todo__edit" onSubmit={commit}>
          <input
            autoFocus
            value={draft}
            maxLength={200}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => event.key === 'Escape' && setEditing(false)}
            aria-label="Edit task"
          />
        </form>
      ) : (
        <button type="button" className="todo__title" onDoubleClick={startEditing}>
          {todo.title}
        </button>
      )}

      <button
        type="button"
        className="todo__remove"
        onClick={() => onRemove(todo)}
        aria-label={`Delete "${todo.title}"`}
      >
        ×
      </button>
    </li>
  )
}
