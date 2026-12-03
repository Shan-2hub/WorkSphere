# Assessment 02 – Core REST API

## 1. Objective

Implement versioned REST APIs for organizations, invitations, teams, projects, milestones, tasks, comments, and activity history using a modular backend architecture.

## 2. Technology Stack

- Node.js
- Express.js
- TypeScript
- Prisma ORM
- PostgreSQL
- Zod validation
- Vitest

## 3. API Architecture

The backend follows a modular architecture:

- **Routes:** Define API endpoints and HTTP methods.
- **Controllers:** Handle HTTP requests and responses.
- **Services:** Contain business logic and authorization checks.
- **Repositories:** Own Prisma queries and writes for each domain module. Services
  retain authorization decisions, validation, business rules, and transaction
  orchestration.
- **Validation:** Validate request parameters and payloads using Zod.
- **Middleware:** Handle authentication, request processing, and error responses.

## 4. Implemented API Modules

- Organizations and organization membership
- Invitations
- Teams and team members
- Projects and milestones
- Tasks and subtasks
- Task comments
- Organization activity history

All organization resource routes require authentication and enforce organization membership.

Project and task lookups are scoped to their parent organization and resource identifiers.

Task updates use optimistic concurrency through `expectedVersion`. Stale updates return `409 Conflict`.

The repository layer is separated by module:

- `organizations/organization.repository.ts`
- `invitations/invitation.repository.ts`
- `teams/team.repository.ts`
- `projects/project.repository.ts`
- `milestones/milestone.repository.ts`
- `tasks/task.repository.ts`
- `comments/comment.repository.ts`
- `activity/activity.repository.ts` (existing repository, extended for membership lookup)

Repository functions accept the active Prisma transaction client for writes
inside existing transactions. Services still own `$transaction` boundaries,
and the repositories preserve tenant-scoped filters, sort order, pagination,
and task version predicates. No route/controller interfaces or database schema
were changed for this extraction.

## 5. API Versioning

All REST API endpoints are versioned under:

`/api/v1`

## 6. Validation and Error Handling

- Zod validates incoming request data.
- Authentication middleware protects secured endpoints.
- Organization membership is checked before accessing organization resources.
- Invalid resource relationships are rejected.
- Standardized error handling prevents exposing internal implementation details.
- Request correlation uses the `X-Request-Id` response header.

## 7. Pagination

Project, task, activity, and invitation listing endpoints support bounded pagination.

Pagination responses include:

- Current page
- Page limit
- Total records
- Total pages

## 8. Subtasks

Subtasks support creation and retrieval under an existing task.

- A parent task must belong to the same organization and project.
- Invalid parent relationships return `404`.
- Subtask creation and its activity event are handled transactionally.

## 9. Testing

Run the following commands from the backend directory:

```bash
npm run typecheck
npm test -- --maxWorkers=1
```

Verification after the repository extraction:

- `npm run typecheck` — passed.
- `npm test -- --maxWorkers=1` — passed; 23 test files and 354 tests.

The automated test suite covers API validation, business logic, authorization, and failure scenarios.

Database integration tests require a dedicated test PostgreSQL database configured through `DATABASE_URL` and migrated before execution.

## 10. Local Setup

From the repository root:

```powershell
Copy-Item .env.example .env
docker compose up --build
```

Services:

- Frontend: `http://localhost:3000`
- Backend health: `http://localhost:4000/api/v1/health`
- Analytics readiness: `http://localhost:8000/ready`

Refer to the root `README.md` for detailed environment configuration and service setup.

## 11. Implementation Safety

Existing API contracts, database schema, authentication, authorization, and business workflows must remain unchanged when making architectural improvements.

Repository separation can be introduced incrementally without changing externally observable API behavior.

## 12. Assessment Status

Implementation and automated test results must be verified before marking this assessment complete.