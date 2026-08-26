import { useId, useState } from 'react'

export function TodoItem({ todo, onToggle, onRename, onRemove }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(todo.title)
  const [blankRejected, setBlankRejected] = useState(false)
  const errorId = useId()

  // Derived so typing clears the message without another handler.
  const showError = blankRejected && !draft.trim()

  const startEditing = () => {
    setDraft(todo.title)
    setBlankRejected(false)
    setEditing(true)
  }

  const cancelEditing = () => {
    setBlankRejected(false)
    setEditing(false)
  }

  const commit = (event) => {
    event.preventDefault()
    const title = draft.trim()
    // Blanking the field used to snap the old title back with no explanation.
    // Stay open and say why instead — same wording the API answers with.
    if (!title) {
      setBlankRejected(true)
      return
    }
    if (title !== todo.title) onRename(todo, title)
    setBlankRejected(false)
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
            onKeyDown={(event) => event.key === 'Escape' && cancelEditing()}
            aria-label="Edit task"
            aria-invalid={showError}
            aria-describedby={showError ? errorId : undefined}
          />
          {showError && (
            <span id={errorId} className="todo__error">
              Title is required
            </span>
          )}
        </form>
      ) : (
        <button
          type="button"
          className="todo__title"
          onClick={startEditing}
          onDoubleClick={startEditing}
          aria-label={`Rename "${todo.title}"`}
        >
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
