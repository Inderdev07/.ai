require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
const { db, initDb } = require('./db');
const { authMiddleware, requireProjectMember, requireProjectAdmin } = require('./middleware');

const app = express();
const PORT = process.env.PORT || 4000;
const supportsReturning = db.client.config.client !== 'sqlite3';

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../client')));

async function insertRecord(table, data, returningFields) {
  if (supportsReturning) {
    const [row] = await db(table).insert(data).returning(returningFields);
    return row;
  }
  const [id] = await db(table).insert(data);
  return db(table).where({ id }).first();
}

async function updateRecord(table, id, data, returningFields) {
  if (supportsReturning) {
    const [row] = await db(table).where({ id }).update(data).returning(returningFields);
    return row;
  }
  await db(table).where({ id }).update(data);
  return db(table).where({ id }).first();
}

function validateEmail(email) {
  return typeof email === 'string' && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);
}

function validateStatus(status) {
  return ['todo', 'in-progress', 'done'].includes(status);
}

function generateToken(user) {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is required in .env');
  }

  return jwt.sign({ id: user.id, email: user.email, name: user.name }, process.env.JWT_SECRET, {
    expiresIn: '7d'
  });
}

app.get('/api/ping', (req, res) => res.json({ message: 'pong' }));

app.post('/api/auth/signup', async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email, and password are required' });
  }
  if (!validateEmail(email)) {
    return res.status(400).json({ error: 'Invalid email' });
  }

  const existing = await db('users').where({ email }).first();
  if (existing) return res.status(400).json({ error: 'Email already registered' });

  const password_hash = await bcrypt.hash(password, 10);
  const user = await insertRecord('users', { name, email, password_hash }, ['id', 'name', 'email']);

  const token = generateToken(user);
  res.json({ user, token });
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });

  const user = await db('users').where({ email }).first();
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const token = generateToken(user);
  res.json({ user: { id: user.id, name: user.name, email: user.email }, token });
});

app.get('/api/projects', authMiddleware, async (req, res) => {
  const projects = await db('projects')
    .join('project_members', 'projects.id', 'project_members.project_id')
    .where('project_members.user_id', req.user.id)
    .select('projects.*', 'project_members.role');

  res.json({ projects });
});

app.post('/api/projects', authMiddleware, async (req, res) => {
  const { name, description } = req.body;
  if (!name) return res.status(400).json({ error: 'Project name is required' });

  const project = await insertRecord(
    'projects',
    { name, description, owner_id: req.user.id },
    ['id', 'name', 'description', 'owner_id', 'created_at']
  );

  await db('project_members').insert({ project_id: project.id, user_id: req.user.id, role: 'admin' });

  res.status(201).json({ project });
});

app.get('/api/projects/:projectId', authMiddleware, requireProjectMember, async (req, res) => {
  const project = await db('projects').where({ id: req.params.projectId }).first();
  if (!project) return res.status(404).json({ error: 'Project not found' });

  const members = await db('project_members')
    .join('users', 'project_members.user_id', 'users.id')
    .where('project_members.project_id', project.id)
    .select('users.id', 'users.name', 'users.email', 'project_members.role');

  res.json({ project, members });
});

app.post('/api/projects/:projectId/members', authMiddleware, requireProjectAdmin, async (req, res) => {
  const projectId = Number(req.params.projectId);
  const { email, role } = req.body;

  if (!email || !validateEmail(email)) return res.status(400).json({ error: 'Valid member email is required' });
  if (!['admin', 'member'].includes(role)) return res.status(400).json({ error: 'Role must be admin or member' });

  const user = await db('users').where({ email }).first();
  if (!user) return res.status(404).json({ error: 'User not found' });

  const existing = await db('project_members').where({ project_id: projectId, user_id: user.id }).first();
  if (existing) return res.status(400).json({ error: 'Member already added' });

  await db('project_members').insert({ project_id: projectId, user_id: user.id, role });
  res.json({ message: 'Member added', member: { id: user.id, name: user.name, email: user.email, role } });
});

app.get('/api/tasks', authMiddleware, async (req, res) => {
  const tasks = await db('tasks')
    .join('projects', 'tasks.project_id', 'projects.id')
    .join('project_members', function () {
      this.on('projects.id', '=', 'project_members.project_id').andOn('project_members.user_id', '=', db.raw('?', [req.user.id]));
    })
    .leftJoin('users as assignees', 'tasks.assignee_id', 'assignees.id')
    .select(
      'tasks.*',
      'projects.name as project_name',
      'assignees.name as assignee_name',
      'assignees.email as assignee_email'
    );

  res.json({ tasks });
});

app.post('/api/tasks', authMiddleware, async (req, res) => {
  const { title, description, project_id, assignee_id, due_date } = req.body;
  if (!title || !project_id) return res.status(400).json({ error: 'Title and project_id are required' });

  const project = await db('projects').where({ id: project_id }).first();
  if (!project) return res.status(404).json({ error: 'Project not found' });

  const membership = await db('project_members').where({ project_id, user_id: req.user.id }).first();
  if (!membership) return res.status(403).json({ error: 'Must be project member to create tasks' });

  if (assignee_id) {
    const assigned = await db('project_members').where({ project_id, user_id: assignee_id }).first();
    if (!assigned) return res.status(400).json({ error: 'Assignee must be a project member' });
  }

  const task = await insertRecord(
    'tasks',
    { title, description, project_id, assignee_id: assignee_id || null, due_date: due_date || null, created_by: req.user.id },
    ['id', 'title', 'description', 'project_id', 'assignee_id', 'status', 'due_date', 'created_at']
  );

  res.status(201).json({ task });
});

app.put('/api/tasks/:taskId', authMiddleware, async (req, res) => {
  const taskId = Number(req.params.taskId);
  const { title, description, status, assignee_id, due_date } = req.body;
  const task = await db('tasks').where({ id: taskId }).first();
  if (!task) return res.status(404).json({ error: 'Task not found' });

  const membership = await db('project_members').where({ project_id: task.project_id, user_id: req.user.id }).first();
  if (!membership) return res.status(403).json({ error: 'Must be project member to update task' });

  if (status && !validateStatus(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }

  if (assignee_id) {
    const assigned = await db('project_members').where({ project_id: task.project_id, user_id: assignee_id }).first();
    if (!assigned) return res.status(400).json({ error: 'Assignee must be a project member' });
  }

  const updated = await updateRecord(
    'tasks',
    taskId,
    {
      title: title || task.title,
      description: description !== undefined ? description : task.description,
      status: status || task.status,
      assignee_id: assignee_id !== undefined ? assignee_id : task.assignee_id,
      due_date: due_date || task.due_date,
      updated_at: db.fn.now()
    },
    ['id', 'title', 'description', 'project_id', 'assignee_id', 'status', 'due_date', 'updated_at']
  );

  res.json({ task: updated });
});

app.get('/api/dashboard', authMiddleware, async (req, res) => {
  const projectCount = await db('project_members').where({ user_id: req.user.id }).count('id as count').first();
  const taskCount = await db('tasks')
    .join('projects', 'tasks.project_id', 'projects.id')
    .join('project_members', function () {
      this.on('projects.id', '=', 'project_members.project_id').andOn('project_members.user_id', '=', db.raw('?', [req.user.id]));
    })
    .count('tasks.id as count')
    .first();

  const overdue = await db('tasks')
    .join('projects', 'tasks.project_id', 'projects.id')
    .join('project_members', function () {
      this.on('projects.id', '=', 'project_members.project_id').andOn('project_members.user_id', '=', db.raw('?', [req.user.id]));
    })
    .where('tasks.due_date', '<', new Date())
    .andWhere('tasks.status', '!=', 'done')
    .count('tasks.id as count')
    .first();

  const statusSummary = await db('tasks')
    .join('projects', 'tasks.project_id', 'projects.id')
    .join('project_members', function () {
      this.on('projects.id', '=', 'project_members.project_id').andOn('project_members.user_id', '=', db.raw('?', [req.user.id]));
    })
    .groupBy('tasks.status')
    .select('tasks.status')
    .count('tasks.id as count');

  res.json({
    projects: Number(projectCount.count),
    tasks: Number(taskCount.count),
    overdue: Number(overdue.count),
    statusSummary
  });
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../client/index.html'));
});

initDb()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Database initialization failed', err);
    process.exit(1);
  });
