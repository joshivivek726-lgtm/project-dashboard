# Project Dashboard

A project-execution tracker that takes a delivery project from **sales hand-off to go-live support**, with four role-based views and workflow automation.

**Stack:** React (Vite) · Node/Express · PostgreSQL · n8n

```mermaid
flowchart LR
  UI[React dashboard<br/>4 role views] -->|REST| API[Express API]
  API -->|SQL| DB[(PostgreSQL)]
  API -->|webhooks| N8N[n8n workflows]
  N8N -->|SQL| DB
```

## What it does

| Role | Does | Automation (n8n) |
|---|---|---|
| **Sales Rep** | Creates the project (client, partner, dates, scope) | Notifies the Resource Manager |
| **Resource Manager** | Allocates the onshore (6 roles) and offshore (4 roles) team | Notifies the PMO, sets status |
| **PMO** | Validates details and resources, signs off | Drafts the client email, starts the project |
| **Execution lead** | Runs Analysis → Build → Validation → Go-Live → Go-Support | Weekly status report (Fridays 5 PM) |

Business rules are enforced by the API, not just the UI: sign-off is blocked until validation passes, Build cannot complete with open tasks, Validation cannot complete with open defects, and the final phase closes the project.

## Repository layout

```
backend/    Express API (server.js)
frontend/   React + Vite dashboard
database/   SQL: schema and small migrations
workflows/  n8n workflows (import as JSON)
scripts/    smoke-test.mjs (end-to-end check), seed-demo.mjs (demo data)
```

## Quick start

**Prerequisites:** Node 18+, PostgreSQL 14+, n8n (Docker is fine).

### 1. Database
```bash
createdb project_dashboard
psql -d project_dashboard -f database/001_schema.sql
psql -d project_dashboard -f database/002_notifications_project_nullable.sql
psql -c "CREATE USER dashboard_user WITH PASSWORD '<choose-a-password>';"
psql -d project_dashboard -f database/003_grants.sql
```

### 2. n8n
1. Create a **Postgres** credential named exactly `Project Dashboard DB` (if n8n runs in Docker and Postgres on your host, use host `host.docker.internal`).
2. Import each file in `workflows/` (**⋯ → Import from file**), attach the credential to the Postgres nodes, then **Publish** each workflow.
3. Edit the placeholder email addresses at the top of the Code nodes in workflows 1, 2 and 4.

| Workflow | Trigger | Does |
|---|---|---|
| 1 Notify Resource Manager | webhook `ae6a2` | Queues a notification, writes audit log |
| 2 Notify PMO | webhook `ae6a3` | Sets status, queues notification |
| 3 Missing details alert | webhook `ae6a4` | Queues an alert for the Sales Rep |
| 4 Weekly status report | Fridays 17:00 | Summarises in-progress projects |
| 5 Client email draft | webhook `ae6a5` | Stores a draft on sign-off, starts the project |

Notifications are written to the `notifications` table (`is_sent = false`). Delivery over email or Slack can be added by extending the workflows.

### 3. Backend
```bash
cd backend
cp .env.example .env     # set DATABASE_URL
npm install
npm start                # http://localhost:3001
```

### 4. Frontend
```bash
cd frontend
cp .env.example .env
npm install
npm run dev              # http://localhost:5173
```

## Try it

```bash
node scripts/seed-demo.mjs     # four fictional projects at different stages
node scripts/smoke-test.mjs    # end-to-end check of the API and the n8n workflows
```

`smoke-test.mjs` fails if the API misbehaves and prints a warning for each n8n workflow that is not published.

## API

| Method | Endpoint | Purpose |
|---|---|---|
| POST / GET | `/api/projects` | Create / list projects |
| GET / PUT | `/api/projects/:id` | Project with team, phases, tasks, reports, defects / update |
| POST | `/api/resources/allocate` | Save the onshore and offshore team |
| POST | `/api/projects/:id/validate` | Check details and resources (`{"notify":true}` alerts the Sales Rep) |
| POST | `/api/projects/:id/signoff` | PMO sign-off, creates the 5 phases |
| POST | `/api/phases/:id/complete` | Complete a phase and start the next |
| PATCH | `/api/phases/:id`, `/api/tasks/:id`, `/api/defects/:id` | Update phase, task, defect |
| POST | `/api/phases/:id/wsr`, `/api/phases/:id/defects` | Add a status report / log a defect |
| GET | `/api/notifications` | Notifications queued by n8n |
| GET | `/health` | Health check |

## Known limitations

- **No authentication yet.** Anyone who can reach the API can use it, so run it on a trusted network only. JWT login and per-role permissions are the next step.
- n8n webhooks are unauthenticated; add header authentication before exposing n8n to the internet.
- Notifications are queued, not delivered.
- The role switcher in the UI is a demo convenience, not access control.

## Roadmap

Login with role-based access · email/Slack delivery · Docker Compose · charts for phase timelines · Jira or ticketing integration (optional).

## Importing the n8n workflows

Import `workflows/project-dashboard.json` into n8n (three dots, then Import from file). The file stores only the *name* of the Postgres credential, not its details, so after importing:

1. Create a Postgres credential named `Project Dashboard DB` with your own database user and password.
2. Open each Postgres node and select that credential.
3. If n8n runs in Docker and Postgres runs on your host, use `host.docker.internal` as the host, not `localhost`.
4. Edit the placeholder `TO_EMAIL` addresses at the top of the **Build Email** and **Build Report** Code nodes.
5. Click **Publish**. The API calls the production webhook URLs (`/webhook/ae6a2` to `ae6a5`), which only exist for published workflows.

## Known limitations

This is a working demo, not a production system.

- **No login.** Anyone who can reach the API can read and change data. Run it on a trusted network only. JWT login with role permissions is the next planned build.
- **The role switcher is a demo convenience**, not access control.
- **n8n webhooks are unauthenticated.** Add header authentication before exposing n8n to the internet.
- **Notifications are queued, not delivered.** They are written to the `notifications` table with `is_sent = false`. No email or Slack message is sent yet.
- **Webhook calls are asynchronous.** The API does not wait for n8n, so a workflow can write slightly after the API has moved on. Workflow 5 guards against this with `status <> 'Completed'`; workflow 2 has a similar theoretical race that has not been observed to cause a problem.
