# Assessment 12 — Cross-stack testing

## Test layers

- **Frontend component tests:** Vitest, React Testing Library, and JSDOM cover
  login validation, API errors, safe post-login navigation, password visibility,
  invitation acceptance, and external redirect rejection.
- **Browser tests:** Playwright runs the sign-in form against a real Next.js
  development server and verifies client validation, authentication failures,
  token non-persistence, and accessible password visibility controls.
- **Node API and database integration tests:** Vitest and Supertest exercise
  Express endpoints against PostgreSQL, including tenant isolation, role
  permissions, stale task versions, activity streams, invitations, storage, and
  webhook error/idempotency paths.
- **Python service tests:** pytest covers analytics validation/metrics, service
  authentication, Redis job queue idempotency, retries, dead-letter recovery,
  delayed reminder promotion/cancellation, worker restart recovery, and SMTP
  delivery behavior with a test SMTP double.

## Reproducible commands

Run these commands from PowerShell:

```powershell
Set-Location C:\WorkSphere\backend
npm run typecheck
npm test -- --maxWorkers=1

Set-Location C:\WorkSphere\frontend
npm test
npm run test:e2e
npm run lint
npm run build

Set-Location C:\WorkSphere\analytics-service
.\.venv\Scripts\python.exe -m pytest -q
```

Database integration tests require the configured PostgreSQL database to be
migrated. E2E tests launch a local frontend server. The Playwright suite mocks
the authentication API; it is not a full browser-to-production-database test.
The worker's SMTP tests use a controlled SMTP double. Provider and hosting
failure behavior beyond these local tests requires external test environments.

## Verified local run

After the Assessment 02 repository extraction:

- Backend typecheck passed.
- Backend full serial suite passed: 23 test files, 354 tests.
- Frontend component suite passed: 3 test files, 10 tests.
- Playwright passed: 3 browser tests.
- Analytics service passed: 38 pytest tests (one third-party deprecation warning).

CI is configured to run the component, browser, API/database, and Python suites.
CI execution itself, branch protection, and artifact retention require GitHub
repository configuration.
