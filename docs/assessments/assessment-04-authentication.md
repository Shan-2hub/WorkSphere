# Assessment 04 - Authentication and authorization

The Express API issues 15-minute JWT access tokens and random refresh tokens.
Only SHA-256 hashes of refresh tokens are stored. Refresh rotation revokes the
old token and persists its replacement in one transaction; concurrent reuse is
rejected. Logout revokes the presented refresh token. Password changes revoke
all active refresh tokens. The authentication middleware verifies the access
token and checks that the account is still active.

Resource services verify organization membership and role before allowing
organization/project operations. Organization roles are `OWNER`, `ADMIN`,
`PROJECT_MANAGER`, `MEMBER`, and read-only `AUDITOR`. Project managers can
create and update projects/milestones; auditors can read task/comment data but
cannot mutate projects, tasks, comments, teams, or milestones. Only owners can
grant the organization `ADMIN` role.

Platform `ADMIN` is modeled separately from organization membership and does
not bypass tenant authorization. Only an authenticated platform admin can
access the aggregate-only `/api/v1/platform/overview` endpoint. Operators
provision existing users from `backend` with:

```powershell
npm run admin:set-platform-role -- <email> <ADMIN|USER>
```

No public role-escalation endpoint exists.

The access token is short-lived but is not individually revoked by logout; it
remains usable until expiry unless the account is deactivated. Refresh-token
rotation, logout, and password-change revocation tests are in
`backend/src/modules/auth/auth.service.test.ts`. Database tests use the
disposable `worksphere_test` database configured in `backend/.env.test`.
