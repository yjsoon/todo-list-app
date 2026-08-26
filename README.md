# Todo

A todo list in React + Vite, running on Cloudflare Workers with a D1 database.

Live at **https://todo-list-app.dark-cell-6287.workers.dev**

This is the only branch. The app used to exist twice — an Express server on `node:sqlite`
under `server/` on `main`, and this Worker under `worker/` on `cloudflare` — with a
byte-identical functional core in both and two HTTP shells that had already drifted apart
on what counted as a valid request. The deployment target is a Worker, so the Worker won
and the Express server is gone.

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

## Testing

```bash
npm test
```

Vitest over `worker/todos.js`, the functional core — pure functions taking plain values
and returning plain values, so the tests need no database, no server and no mocks.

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
  0002_created_at_utc.sql
src/
  api.js     fetch wrapper for the API
  useTodos.js  hook owning the list and its mutations
  App.jsx    list, composer, filters
  TodoItem.jsx  a single row (click a task to rename it)
test/
  todos.test.js   the pure core: validation and mapping rules
  routes.test.js  the HTTP contract, over a real SQLite-backed D1 stub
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

Every response, success or failure, is JSON. Errors are `{ "error": "..." }` — including
unmatched `/api` routes, unparseable bodies and unexpected exceptions.

`createdAt` is an ISO-8601 instant in UTC (`2026-08-26T08:27:07Z`), so clients parse it
as the instant it actually is rather than in whatever timezone they happen to be in.

There is no collection-level `DELETE /api/todos`. It cleared every completed row for
everybody in one unauthenticated request, and saved only a few clicks; "Clear completed"
in the UI now deletes rows individually. The trade-off is that clearing is now N requests
against a 100-per-minute limit, so clearing a list of more than about a hundred finished
tasks will trip the limit part-way. It fails honestly -- the rows that went are gone, the
rest stay, and the list refetches -- but it is the one place the two halves of the access
decision below pull against each other.

Deleting is undoable for a few seconds, both for a single task and for a clear. Undo
re-creates rather than resurrects: there is no soft delete and create takes no id, so a
restored task is a new row with a new id and a new `createdAt`.

## A note on access

The API is deliberately open — no authentication, one shared list, anybody with the URL
can add, rename, toggle and delete. That is the intended shape for a demo, and the
decision is a considered one rather than an oversight: the damage is bounded by a
Cloudflare rate-limit binding on `/api/*` and by dropping the bulk-delete route above.
Giving lists an owner, or putting the whole thing behind Cloudflare Access, are the two
routes to a version safe to share widely.
