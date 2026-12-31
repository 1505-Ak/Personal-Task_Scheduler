const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');

const app = express();
const production = process.argv.includes('--production');
if (production) process.env.NODE_ENV = 'production';
const PORT = Number(process.env.PORT || (production ? 3000 : 3001));
const configuredTasksFile = process.env.TASKS_FILE?.trim();
const TASKS_FILE = configuredTasksFile
  ? path.resolve(configuredTasksFile)
  : path.join(__dirname, 'tasks.json');

// Middleware
if (!production) app.use(cors());
app.use(express.json());

// Initialize a new store without replacing an existing file.
try {
  fs.writeFileSync(TASKS_FILE, '[]', { flag: 'wx' });
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
}

const readTasks = () => {
  const tasks = JSON.parse(fs.readFileSync(TASKS_FILE, 'utf8'));
  if (!Array.isArray(tasks)) throw new Error('Task store must contain an array');
  return tasks;
};

const writeTasks = (tasks) => {
  // Write beside the store so the rename can replace it atomically.
  const temporaryFile = `${TASKS_FILE}.${randomUUID()}.tmp`;
  try {
    fs.writeFileSync(temporaryFile, JSON.stringify(tasks, null, 2), { flag: 'wx' });
    fs.renameSync(temporaryFile, TASKS_FILE);
  } finally {
    fs.rmSync(temporaryFile, { force: true });
  }
};

function isValidDueDate(value) {
  if (value == null || value === '') return true;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(value)) return false;

  const day = value.slice(0, 10);
  const midnight = new Date(day);
  return Number.isFinite(Date.parse(value)) &&
    Number.isFinite(midnight.getTime()) &&
    midnight.toISOString().slice(0, 10) === day;
}

function taskFields(body, creating = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;

  const { title, description, priority, dueDate, category, completed } = body;
  if (
    ((creating || title !== undefined) && (typeof title !== 'string' || !title.trim())) ||
    (description !== undefined && typeof description !== 'string') ||
    (priority !== undefined && !['low', 'medium', 'high'].includes(priority)) ||
    !isValidDueDate(dueDate) ||
    (category !== undefined && typeof category !== 'string') ||
    (completed !== undefined && typeof completed !== 'boolean')
  ) return null;

  return Object.fromEntries(Object.entries({
    title: title?.trim(), description, priority, dueDate: dueDate === '' ? null : dueDate, category, completed
  }).filter(([, value]) => value !== undefined));
}

// Hosting readiness check. Return only the status, never task data.
app.get('/api/health', (_req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    readTasks();
    res.json({ status: 'ok' });
  } catch {
    res.status(503).json({ status: 'unavailable' });
  }
});

// Get all tasks
app.get('/api/tasks', (req, res) => {
  const tasks = readTasks();
  res.json(tasks);
});

// Create a new task
app.post('/api/tasks', (req, res) => {
  const fields = taskFields(req.body, true);
  if (!fields) return res.status(400).json({ error: 'Invalid task fields' });
  const { title, description, priority, dueDate, category } = fields;
  const tasks = readTasks();
  
  const newTask = {
    id: randomUUID(),
    title,
    description: description || '',
    priority: priority || 'medium',
    dueDate: dueDate || null,
    category: category || 'general',
    completed: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  
  tasks.push(newTask);
  writeTasks(tasks);
  res.status(201).json(newTask);
});

// Update a task
app.put('/api/tasks/:id', (req, res) => {
  const { id } = req.params;
  const tasks = readTasks();
  const taskIndex = tasks.findIndex(task => task.id === id);
  
  if (taskIndex === -1) {
    return res.status(404).json({ error: 'Task not found' });
  }
  
  const fields = taskFields(req.body);
  if (!fields) return res.status(400).json({ error: 'Invalid task fields' });

  tasks[taskIndex] = {
    ...tasks[taskIndex],
    ...fields,
    updatedAt: new Date().toISOString()
  };
  
  writeTasks(tasks);
  res.json(tasks[taskIndex]);
});

// Delete a task
app.delete('/api/tasks/:id', (req, res) => {
  const { id } = req.params;
  const tasks = readTasks();
  const filteredTasks = tasks.filter(task => task.id !== id);
  
  if (tasks.length === filteredTasks.length) {
    return res.status(404).json({ error: 'Task not found' });
  }
  
  writeTasks(filteredTasks);
  res.status(204).send();
});

// Toggle task completion
app.patch('/api/tasks/:id/toggle', (req, res) => {
  const { id } = req.params;
  const tasks = readTasks();
  const taskIndex = tasks.findIndex(task => task.id === id);
  
  if (taskIndex === -1) {
    return res.status(404).json({ error: 'Task not found' });
  }
  
  tasks[taskIndex].completed = !tasks[taskIndex].completed;
  tasks[taskIndex].updatedAt = new Date().toISOString();
  
  writeTasks(tasks);
  res.json(tasks[taskIndex]);
});

app.use((error, _req, res, next) => {
  if (res.headersSent) return next(error);

  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Request body must be valid JSON' });
  }
  if (error.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large' });
  }
  if (error.status >= 400 && error.status < 500) {
    return res.status(error.status).json({ error: 'Invalid request' });
  }

  console.error('Task API request failed:', error);
  return res.status(500).json({ error: 'Task request could not be completed' });
});

async function start() {
  const hostname = process.env.HOST || '127.0.0.1';
  if (production) {
    const next = require('next')({ dev: false, hostname, port: PORT });
    await next.prepare();
    const handle = next.getRequestHandler();
    app.use((req, res, nextMiddleware) => {
      handle(req, res).catch(nextMiddleware);
    });
  }

  app.listen(PORT, hostname, () => {
    console.log(`Task Scheduler listening on http://${hostname}:${PORT}`);
  });
}

start().catch((error) => {
  console.error('Could not start Task Scheduler:', error);
  process.exitCode = 1;
});
