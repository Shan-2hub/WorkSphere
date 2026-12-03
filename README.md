# WorkSphere

WorkSphere is a project and task management application with a Next.js web client, an Express/Prisma API, a PostgreSQL database, and a FastAPI analytics service backed by Redis and a background worker.

## Requirements

- Docker Desktop with Docker Compose v2 (recommended), or Node.js/npm and Python 3.11+ for running individual services
- Git

## Run the complete local stack

From the repository root in PowerShell:

```powershell
Copy-Item .env.example .env
# Edit .env and replace both example values with separate random secrets.
docker compose up --build
```

Open the web app at <http://localhost:3000>. The API health check is at <http://localhost:4000/api/v1/health>; analytics readiness is at <http://localhost:8000/ready>. Compose starts PostgreSQL, Redis, the API, analytics service, worker, and frontend. The backend container applies checked-in Prisma migrations before serving requests.

Stop the stack with `Ctrl+C`, or run `docker compose down` in another terminal. This keeps named data volumes. `docker compose down --volumes` deletes the local database and Redis data; use it only when you intentionally want to reset local state.

The committed compose file is for local development, not internet-facing production. Do not reuse its local database credentials or fallback secrets on a shared host.

## Run services individually

Start PostgreSQL and Redis first (for example, `docker compose up -d postgres redis`). Set the backend environment variables in the current PowerShell session, then:

```powershell
cd backend
npm ci
$env:DATABASE_URL = "postgresql://worksphere_user:worksphere_password@localhost:5432/worksphere?schema=public"
$env:JWT_ACCESS_SECRET = "replace-with-a-long-random-secret"
$env:FRONTEND_URL = "http://localhost:3000"
npm run db:generate
npx prisma migrate deploy
npm run dev
```

Run the frontend in a second terminal:

```powershell
cd frontend
npm ci
$env:NEXT_PUBLIC_API_URL = "http://localhost:4000/api/v1"
npm run dev
```

Run analytics and its worker in separate terminals after Redis is available:

```powershell
cd analytics-service
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
$env:ANALYTICS_SERVICE_TOKEN = "replace-with-a-separate-random-token"
$env:REDIS_URL = "redis://localhost:6379/0"
python -m uvicorn app.main:app --reload --port 8000
```

In another terminal, activate the same virtual environment and run `python -m app.worker`. The analytics API schema is served by FastAPI at `/openapi.json` when the service is running.

## Tests and checks

Run backend tests and type checking:

```powershell
cd backend
npm ci
npm run db:generate
npm test
npm run typecheck
```

Run frontend lint and production build:

```powershell
cd frontend
npm ci
npm run lint
npm run build
```

Run analytics tests:

```powershell
cd analytics-service
python -m pip install -r requirements.txt
python -m pytest
```

Backend integration tests require a reachable PostgreSQL database named `worksphere_test`. Apply the checked-in migrations to that dedicated database, and set a test-only `DATABASE_URL` (and any test-only secrets) in the ignored `backend/.env.test` or the test process environment. The guard in `backend/src/test/env.setup.ts` rejects database URLs that do not contain `worksphere_test`; never point tests at a database containing data you need. The CI workflow provisions its own disposable test database.

## Repository guide

- `frontend/` — Next.js application
- `backend/` — Express API, Prisma schema, migrations, and tests
- `analytics-service/` — FastAPI analytics API, Redis queue worker, and tests
- `docs/assessments/` — assessment deliverables
- `docs/api/` — API reference and Postman collection
- `infrastructure/production/` — example local production Compose, reverse proxy, TLS, backup, restore, and monitoring templates
- `.github/` — repository contribution templates and workflow templates

Production hosting, DNS, trusted TLS certificates, GitHub environment reviewers, and secret values must be supplied and configured by the repository owner; this repository does not provision infrastructure or claim a deployment has taken place. See `docs/assessments/assessment-10-15.md`.