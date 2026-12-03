# Assessment 07 — Real-Time Updates and Background Jobs

## Real-time workspace activity

The backend publishes committed task and project activity with PostgreSQL
`NOTIFY`. Authenticated organization members can subscribe to the server-sent
event route:

```text
GET /api/v1/organizations/:organizationId/activity/stream
```

The server checks organization membership before opening the stream and filters
notifications by organization. Events are emitted only after their database
transaction commits. Heartbeats keep idle connections open, and disconnects
release the PostgreSQL listener. The frontend workspace consumes these events
to refresh task, project, and activity data.

## Background jobs

The FastAPI analytics service and Redis worker support analytics, task
notification, and due-date reminder jobs. Service-to-service endpoints require
`X-Service-Token`; job submission accepts an `Idempotency-Key`.

| Endpoint | Purpose |
| --- | --- |
| `POST /api/v1/jobs/analytics` | Queue analytics processing |
| `POST /api/v1/jobs/notifications` | Queue an immediate task email |
| `POST /api/v1/jobs/reminders` | Schedule an email for a task due date |
| `DELETE /api/v1/jobs/reminders/:taskId` | Cancel pending reminders when task details change |
| `GET /api/v1/jobs/:jobId` | Read job status and completed result |
| `GET /api/v1/jobs/analytics/dead-letter` | Inspect failed jobs |
| `POST /api/v1/jobs/analytics/dead-letter/:jobId/retry` | Requeue a dead-letter job |

Reminder jobs are stored in a Redis sorted set until due, then atomically
promoted to the worker queue. Task assignment/status changes enqueue
notifications; assigned, incomplete tasks with due dates receive reminders
scheduled 24 hours before the due date. Updating the assignee, due date, or
status cancels and replaces a pending reminder. Completing or unassigning a
task cancels it.

The worker recovers unfinished jobs after restart, retries failures up to
`JOB_MAX_ATTEMPTS`, and records exhausted jobs in the dead-letter queue. Redis
scripts protect enqueue idempotency, job promotion, cancellation, and retry
transitions. Email delivery uses SMTP settings; a stable `Message-ID` helps
downstream mail systems identify retries but does not guarantee exactly-once
delivery.

## Configuration and validation

For local Compose use, configure the placeholders in the root `.env.example`
with private local values. Compose routes SMTP to Mailpit; messages appear at
`http://localhost:8025` and are not sent to real recipients. A production SMTP
provider and its credentials are external deployment configuration.

Run the relevant checks from PowerShell:

```powershell
Set-Location C:\WorkSphere\analytics-service
.\.venv\Scripts\python.exe -m pytest -q

Set-Location C:\WorkSphere\backend
npm run typecheck
npm test -- --maxWorkers=1 src\modules\tasks\task-notifications.test.ts src\modules\activity\activity.integration.test.ts src\modules\projects\project.integration.test.ts

Set-Location C:\WorkSphere
docker compose --env-file .env.example config --quiet
```

Automated tests cover Redis queue idempotency, delayed promotion and
cancellation, worker delivery/retry/restart behavior, service authentication,
and tenant-authorized real-time activity. Compose syntax validation does not
replace a live SMTP/provider delivery check.
