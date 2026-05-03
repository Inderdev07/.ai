const jwt = require('jsonwebtoken');
const { db } = require('./db');

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Missing auth token' });

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = payload;
    next();
  } catch (err) {
    res.status(401).json({ error: 'Invalid auth token' });
  }
}

async function requireProjectMember(req, res, next) {
  const projectId = Number(req.params.projectId || req.body.projectId || req.query.projectId);
  if (!projectId) return res.status(400).json({ error: 'Missing projectId' });

  const membership = await db('project_members')
    .where({ project_id: projectId, user_id: req.user.id })
    .first();

  if (!membership) {
    return res.status(403).json({ error: 'Access denied: project membership required' });
  }

  req.membership = membership;
  next();
}

async function requireProjectAdmin(req, res, next) {
  const projectId = Number(req.params.projectId || req.body.projectId || req.query.projectId);
  if (!projectId) return res.status(400).json({ error: 'Missing projectId' });

  const membership = await db('project_members')
    .where({ project_id: projectId, user_id: req.user.id })
    .first();

  if (!membership || membership.role !== 'admin') {
    return res.status(403).json({ error: 'Admin role required' });
  }

  req.membership = membership;
  next();
}

module.exports = { authMiddleware, requireProjectMember, requireProjectAdmin };
