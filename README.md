# Ledger — Full-Stack Task Manager

A real client/server task manager:

- **Backend:** Node.js + Express REST API (`/backend`)
- **Database:** SQLite, stored in a local file `backend/ledger.db` (created automatically, no setup needed)
- **Frontend:** Plain HTML/CSS/JS (`/frontend`), served by the backend and talking to it over `/api`

## Project structure

```
ledger-fullstack/
├── backend/
│   ├── server.js         Express app + API routes + SQLite schema
│   ├── package.json
│   ├── .env               Local config (gitignored)
│   ├── .env.example       Config template (safe to commit)
│   └── .gitignore
├── frontend/
│   ├── index.html         Markup only
│   ├── styles.css         All styling
│   └── app.js             All UI logic, calls the API with fetch()
└── README.md
```

## Run it

1. Install [Node.js](https://nodejs.org) (v18 or newer) if you don't have it.
2. Open a terminal in the `backend` folder:

   ```
   cd ledger-fullstack/backend
   npm install
   npm start
   ```

   A `.env` file is already included with sensible local defaults, so this works out of the box. `.env.example` documents each variable if you want to change anything.

3. Open your browser to **http://localhost:3001** — the same server serves the frontend and the API, so there's nothing else to configure.

## Configuration (`backend/.env`)

| Variable      | Default          | Notes                                                                 |
|---------------|------------------|------------------------------------------------------------------------|
| `PORT`        | `3001`           | Most hosts set this for you automatically in production.              |
| `DB_PATH`     | `./ledger.db`    | Point this at a mounted persistent disk/volume path when deploying — see below. |
| `CORS_ORIGIN` | `*`              | Restrict to your frontend's URL if you ever split it onto a different origin. |

`.env` is gitignored — it holds local values only. `.env.example` is the template that's safe to commit.

Your tasks and projects are saved in `backend/ledger.db` (a real SQLite database file) and will still be there the next time you start the server.

## API reference

| Method | Route              | Description                |
|--------|---------------------|-----------------------------|
| GET    | `/api/projects`     | List all projects           |
| POST   | `/api/projects`     | Create a project `{name}`   |
| DELETE | `/api/projects/:id` | Delete a project            |
| GET    | `/api/tasks`        | List all tasks              |
| POST   | `/api/tasks`        | Create a task                |
| PUT    | `/api/tasks/:id`    | Update a task (any fields)  |
| DELETE | `/api/tasks/:id`    | Delete a task               |

## Deploying it later

Because the frontend and backend are served from the same Express app, you can deploy this as one unit to any Node host (Render, Railway, Fly.io, a VPS, etc.) — just run `npm install && npm start` on the server. If you outgrow SQLite (e.g. multiple servers/instances), swap it for PostgreSQL by changing the database calls in `server.js`.
