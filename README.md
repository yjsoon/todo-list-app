# Todo

A todo list in React + Vite, running on Cloudflare Workers with a D1 database.

Live at **https://todo-list-app.dark-cell-6287.workers.dev**

## Running it

```bash
npm install
npx wrangler d1 migrations apply todo-list-app --local
npm run dev
```

One process serves everything on `http://localhost:5173`. The Cloudflare Vite plugin
runs the Worker inside the dev server, so the client and the API share an origin in
development exactly as they do in production — there is no proxy to configure. Local D1
is a real SQLite file under `.wrangler/state`, so development works offline.

## Deploying

```bash
npx wrangler d1 migrations apply todo-list-app --remote   # only when the schema changes
npm run deploy
```

The Worker and the built assets ship as a single unit.

## How it fits together

```
worker/
  todos.js   pure validation and mapping - no database, no HTTP
  db.js      all D1 queries, taking the binding as an argument
  index.js   Hono routes
migrations/
  0001_create_todos.sql
src/
  api.js     fetch wrapper for the API
  useTodos.js  hook owning the list and its mutations
  App.jsx    list, composer, filters
  TodoItem.jsx  a single row (double-click a task to rename it)
```

`/api/*` hits the Worker first; everything else is served from static assets, falling
back to `index.html` so client-side routes resolve.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/todos` | List every todo |
| POST | `/api/todos` | Create one — `{ "title": "..." }` |
| PATCH | `/api/todos/:id` | Update title, completed, or both |
| DELETE | `/api/todos/:id` | Delete one |
| DELETE | `/api/todos` | Clear all completed |
