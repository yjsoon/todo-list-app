import { useEffect, useId, useRef, useState } from 'react'

export function TodoItem({ todo, onToggle, onRename, onRemove }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(todo.title)
  const [blankRejected, setBlankRejected] = useState(false)
  const errorId = useId()
  const titleRef = useRef(null)
  // Only pull focus back when we closed the editor; if the user tabbed away,
  // yanking them back to this row is worse than doing nothing.
  const returnFocus = useRef(false)

  // Derived so typing clears the message without another handler.
  const showError = blankRejected && !draft.trim()

  useEffect(() => {
    if (!editing && returnFocus.current) {
      returnFocus.current = false
      titleRef.current?.focus()
    }
  }, [editing])

  const startEditing = () => {
    setDraft(todo.title)
    setBlankRejected(false)
    setEditing(true)
  }

  const closeEditor = (restoreFocus) => {
    setBlankRejected(false)
    returnFocus.current = restoreFocus
    setEditing(false)
  }

  const commit = (event) => {
    event.preventDefault()
    const title = draft.trim()
    const abandoning = event.type === 'blur'

    // Blanking the field used to snap the old title back with no explanation.
    // Say why instead -- but only when Enter was pressed, which is the user
    // asking to save. Clicking away is abandoning the edit, so just revert:
    // holding the row open with an error nobody can reach is its own trap.
    if (!title) {
      if (abandoning) return closeEditor(false)
      setBlankRejected(true)
      return
    }

    if (title !== todo.title) onRename(todo, title)
    closeEditor(!abandoning)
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
            onKeyDown={(event) => event.key === 'Escape' && closeEditor(true)}
            aria-label="Edit task"
            aria-invalid={showError}
            aria-describedby={showError ? errorId : undefined}
          />
          {/* Always mounted: a description added to an input that already has
              focus is not re-announced, so the message has to be an alert that
              fires on its own text changing. */}
          <span id={errorId} role="alert" className="todo__error">
            {showError ? 'Title is required' : ''}
          </span>
        </form>
      ) : (
        <button
          ref={titleRef}
          type="button"
          className="todo__title"
          onClick={startEditing}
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
