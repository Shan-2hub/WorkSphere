# Assessment 03 - PostgreSQL data model

Prisma models define users, organizations, memberships, projects, milestones,
tasks, comments, attachment metadata, refresh tokens, invitations, teams, and
activity events. PostgreSQL owns the authoritative records; the analytics
service consumes exports/payloads and does not duplicate that ownership.

## Integrity and concurrency

- Unique constraints prevent duplicate user emails, organization slugs,
  memberships, team membership, and storage keys.
- Tenant/project composite foreign keys prevent a task, comment, subtask,
  milestone, or attachment metadata row from referencing a resource in another
  organization or project.
- Indexes support organization membership/resource lookup, task status and
  due-date filtering, activity timelines, and attachment lookup by task.
- Task writes that also append activity history use a database transaction.
- Task updates use a version predicate and increment in the same update
  transaction. A stale version returns `409` and does not append a successful
  activity event.
- Subtasks are deliberately limited to one level; the parent relation is
  constrained to the same organization and project.
- Attachment rows contain storage metadata and a unique object key, not file
  bytes. A real object-storage adapter and signed download/upload flow are a
  separate integration deliverable; this schema does not claim that storage is
  already integrated.

## Migration and validation

The new migration adds first-level task hierarchy and attachment metadata and
replaces single-column task/project references with tenant-aware composite
foreign keys. It also checks that attachment size is nonnegative. The
following migration adds project-manager and auditor organization roles and a
separate platform-role enum. Both migrations were applied to the disposable
`worksphere_test` PostgreSQL database.

```powershell
cd backend
npx prisma validate
npx prisma migrate deploy
npx prisma generate
```

Migrations should be applied to a disposable/local database first, then tested
against a staging snapshot before production. Existing records that violate
the new composite constraints will cause the migration to fail instead of
silently rewriting tenant ownership.

## Database Entity Relationship Diagram

The WorkSphere PostgreSQL database structure and entity
relationships are documented in:

- [Database ERD](../architecture/database-erd.mmd)

The diagram represents the relationships between users,
organizations, memberships, projects, tasks, milestones,
comments, attachments, teams, invitations, activity logs,
refresh tokens, and integration webhook events.

The Prisma schema and PostgreSQL migrations remain the
authoritative definitions of database constraints.
