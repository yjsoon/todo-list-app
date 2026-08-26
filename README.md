# Todo

A todo list in React + Vite, backed by a SQLite database.

## Running it

```bash
npm install
npm run dev
```

That starts both halves at once: the API on `http://localhost:3001` and the app on
`http://localhost:5173`. Vite proxies `/api` through to the server, so there is nothing
to configure.

## Testing

```bash
npm test              # the server suite
npm run test:coverage # the same, with a coverage report
```

Tests use Node's built-in runner, so there is nothing extra to install. Each file gets
its own process and its own throwaway database under the system temp directory, so the
suite never touches `data/todos.db`.

## How it fits together

```
server/
  todos.js   pure validation and mapping - no database, no HTTP
  db.js      all SQL, using Node's built-in node:sqlite
  index.js   Express routes
  test/      the server suite, run with node:test
src/
  api.js     fetch wrapper for the API
  useTodos.js  hook owning the list and its mutations
  App.jsx    list, composer, filters
  TodoItem.jsx  a single row (double-click a task to rename it)
```

The database lives at `data/todos.db` and is created on first run. Set `DB_PATH` to put
it elsewhere.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/todos` | List every todo |
| POST | `/api/todos` | Create one — `{ "title": "..." }` |
| PATCH | `/api/todos/:id` | Update title, completed, or both |
| DELETE | `/api/todos/:id` | Delete one |
| DELETE | `/api/todos` | Clear all completed |

## Notes

`node:sqlite` ships with Node itself, so there is no native module to compile. It prints
an experimental warning on startup, which is harmless. Requires Node 22 or newer.
