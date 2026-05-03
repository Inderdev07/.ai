# Team Task Manager

A full-stack task management app for projects, teams, and role-based task tracking.

## Features
- Authentication with signup/login
- Project creation and team membership
- Task creation, assignment, status tracking, and overdue detection
- Dashboard summary for projects, tasks, and overdue items
- Role-based access control: Admin vs Member per project
- REST API backend with database persistence
- Static frontend UI with vanilla JavaScript

## Tech stack
- Node.js + Express
- SQLite / PostgreSQL via Knex
- JWT authentication
- Railway-ready deployment

## Local setup
1. Copy `.env.example` to `.env`
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the server:
   ```bash
   npm run dev
   ```
4. Open `http://localhost:4000`

## Deployment
- Set `DATABASE_URL` to your Railway Postgres connection string
- Set `JWT_SECRET` in Railway environment variables
- Use `npm start` to launch the app

## API endpoints
- `POST /api/auth/signup`
- `POST /api/auth/login`
- `GET /api/projects`
- `POST /api/projects`
- `GET /api/projects/:projectId`
- `POST /api/projects/:projectId/members`
- `GET /api/tasks`
- `POST /api/tasks`
- `PUT /api/tasks/:taskId`
- `GET /api/dashboard`
