require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');
const Database = require('better-sqlite3');

const app = express();
const PORT = process.env.PORT || 3001;
const DB_PATH = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.join(__dirname, 'ledger.db');
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';

// ---------- Database setup ----------
const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    color TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    desc TEXT DEFAULT '',
    project_id TEXT,
    priority TEXT DEFAULT 'medium',
    due TEXT,
    done INTEGER DEFAULT 0,
    completed_at TEXT,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL
  );
`);

// Seed default projects on first run
const PROJECT_COLORS = ['#E8A33D', '#4FA88A', '#5B7DA6', '#D9584F', '#B08BD1', '#7CC0C4'];
const projectCount = db.prepare('SELECT COUNT(*) AS c FROM projects').get().c;
if (projectCount === 0) {
  const insert = db.prepare('INSERT INTO projects (id, name, color) VALUES (?, ?, ?)');
  insert.run('p_inbox', 'Inbox', PROJECT_COLORS[0]);
  insert.run('p_work', 'Work', PROJECT_COLORS[1]);
  insert.run('p_personal', 'Personal', PROJECT_COLORS[2]);
}

// ---------- Middleware ----------
app.use(cors({ origin: CORS_ORIGIN }));
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'frontend')));

const uid = (prefix) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

// ---------- Projects API ----------
app.get('/api/projects', (req, res) => {
  const rows = db.prepare('SELECT * FROM projects').all();
  res.json(rows);
});

app.post('/api/projects', (req, res) => {
  const { name } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: 'name is required' });
  const count = db.prepare('SELECT COUNT(*) AS c FROM projects').get().c;
  const color = PROJECT_COLORS[count % PROJECT_COLORS.length];
  const id = uid('p');
  db.prepare('INSERT INTO projects (id, name, color) VALUES (?, ?, ?)').run(id, name.trim(), color);
  res.status(201).json({ id, name: name.trim(), color });
});

app.delete('/api/projects/:id', (req, res) => {
  db.prepare('DELETE FROM projects WHERE id = ?').run(req.params.id);
  db.prepare('UPDATE tasks SET project_id = NULL WHERE project_id = ?').run(req.params.id);
  res.status(204).end();
});

// ---------- Tasks API ----------
function serializeTask(row) {
  return {
    id: row.id,
    title: row.title,
    desc: row.desc,
    projectId: row.project_id,
    priority: row.priority,
    due: row.due,
    done: !!row.done,
    completedAt: row.completed_at,
    createdAt: row.created_at
  };
}

app.get('/api/tasks', (req, res) => {
  const rows = db.prepare('SELECT * FROM tasks ORDER BY created_at DESC').all();
  res.json(rows.map(serializeTask));
});

app.post('/api/tasks', (req, res) => {
  const { title, desc = '', projectId = null, priority = 'medium', due = null } = req.body;
  if (!title || !title.trim()) return res.status(400).json({ error: 'title is required' });
  const id = uid('t');
  const createdAt = Date.now();
  db.prepare(`
    INSERT INTO tasks (id, title, desc, project_id, priority, due, done, completed_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 0, NULL, ?)
  `).run(id, title.trim(), desc, projectId, priority, due, createdAt);
  const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
  res.status(201).json(serializeTask(row));
});

app.put('/api/tasks/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM tasks WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'task not found' });

  const {
    title = existing.title,
    desc = existing.desc,
    projectId = existing.project_id,
    priority = existing.priority,
    due = existing.due,
    done = !!existing.done,
    completedAt = existing.completed_at
  } = req.body;

  db.prepare(`
    UPDATE tasks SET title = ?, desc = ?, project_id = ?, priority = ?, due = ?, done = ?, completed_at = ?
    WHERE id = ?
  `).run(title, desc, projectId, priority, due, done ? 1 : 0, done ? completedAt : null, req.params.id);

  const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(req.params.id);
  res.json(serializeTask(row));
});

app.delete('/api/tasks/:id', (req, res) => {
  db.prepare('DELETE FROM tasks WHERE id = ?').run(req.params.id);
  res.status(204).end();
});

app.listen(PORT, () => {
  console.log(`Ledger server running at http://localhost:${PORT}`);
  console.log(`Using database file: ${DB_PATH}`);
});
