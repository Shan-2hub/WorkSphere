# Assessment 01 - Frontend architecture

The frontend uses Next.js App Router route groups for authentication and the
workspace, TypeScript, Tailwind CSS, reusable layout components, and a shared
workspace context. The workspace layout checks the current session before
rendering protected pages. API calls use a shared client, schema validation is
provided by Zod, and organization/project/task screens use the versioned API.

The authenticated workspace currently uses a shared responsive shell with
role-aware organization identity and project-creation controls. Organization
roles include `OWNER`, `ADMIN`, `PROJECT_MANAGER`, `MEMBER`, and read-only
`AUDITOR`. The account profile is loaded from `/auth/me`; it no longer displays
hard-coded identity data.

Project, task, and team mutation controls are hidden for roles that cannot
perform those actions; backend checks remain authoritative.

Organization dashboard copy and available controls vary by role. Platform
`ADMIN` is modeled separately from organization membership and defaults to
`USER`. Platform admins have a separate aggregate-only overview; it does not
bypass organization membership. An operator provisions this role with
`npm run admin:set-platform-role -- <email> <ADMIN|USER>` from `backend`.
Client-side visibility is for UX only; API authorization is the security
boundary.

Run the frontend from `frontend`:

```powershell
npm run lint
npm run build
```
