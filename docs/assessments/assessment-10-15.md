# Assessments 10, 11, 13, 14, and 15 — repository deliverables

This document indexes repository-level governance, CI, API, operational, and incident-response materials. These are configuration/documentation templates; no external hosting, DNS, GitHub environment, secret, or deployment has been configured by this work.

## Assessment 10 — repository governance

- `.github/CODEOWNERS` provides a repository-wide owner-routing placeholder. Replace `@REPLACE_WITH_GITHUB_TEAM_OR_USER` with a real, accessible GitHub user/team.
- `.github/ISSUE_TEMPLATE/` contains bug and feature request forms; update the security-advisory contact URL in `config.yml` to the actual repository.
- `.github/pull_request_template.md` prompts for tests, documentation, security, operations, and sanitized evidence.

## Assessment 11 — continuous delivery controls

- `.github/workflows/ci.yml` runs the serial backend test suite/typecheck, frontend lint/component/Playwright tests and build, analytics tests, dependency scans, and application container builds on pull requests and pushes to `main`.
- `.github/workflows/publish-images.yml` verifies a tagged release before publishing the three application images to GHCR using the repository `GITHUB_TOKEN`.
- `.github/workflows/staging-deploy-template.yml` is a manual SSH staging deployment template using the `staging` GitHub Environment and an operator-provisioned staging environment file.
- `.github/workflows/deploy-template.yml` and `rollback-template.yml` are manual SSH deployment templates targeting the `production` GitHub Environment.
- Configure the `staging` and `production` environments, their required reviewers and branch policies, and secrets `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS` plus variable `DEPLOY_PATH`.
- The host must have Docker Compose, a checked-out repository with restricted read-only Git access, the appropriate private environment file, DNS/TLS, environment-specific secrets, and a pre-approved release/rollback ref. Limit SSH permissions. Deployment templates do not run until manually dispatched and configured.

## Assessment 13 — API reference and verification

- `docs/api/express-openapi.yaml` documents the Express routes and request contracts described by the registered routers and request schemas.
- `docs/api/analytics-openapi.yaml` documents FastAPI analytics, notification, reminder, dead-letter, and status endpoints, payload shapes, service-token authentication, and response conditions.
- `docs/api/worksphere.postman_collection.json` includes synthetic request examples. Import it into Postman, set collection variables locally, and do not export/share real tokens. For current FastAPI-generated OpenAPI use `http://localhost:8000/openapi.json`.
- Express's router source and Zod validation remain authoritative if behavior evolves; keep the specs and collection synchronized when routes or schemas change.
- The production Nginx template applies a `20r/s` per-client API limit with a burst of 40; rejected requests use Nginx's default `503`. The local Express service does not enforce this ingress limit when accessed directly.

## Assessment 14 — deployment, continuity, and monitoring

- `infrastructure/production/compose.production.example.yml` is a production deployment template separate from the local root `docker-compose.yml`. PostgreSQL, Redis, the API, analytics service, and worker use an internal network; the backend and worker have a separate egress network for SMTP/S3, while only the reverse proxy, frontend, and API are attached to ingress. Staging and production deployments use distinct Compose project names so their networks and persistent volumes are isolated. The template expects an operator-provisioned S3 endpoint and SMTP provider.
- `infrastructure/production/nginx.conf.example` includes HTTP-to-HTTPS redirection, TLS settings, domain substitution, and proxy routing. `infrastructure/production/.env.production.example` contains placeholders only for host configuration, storage, SMTP, and service secrets.
- `infrastructure/production/scripts/` contains opt-in PostgreSQL backup/restore templates; test a restore to an isolated database before relying on backups.
- `infrastructure/monitoring/` contains Prometheus/blackbox exporter examples and endpoint probes. Configure alert delivery, retention, disk capacity, and operational ownership.

Before any real deployment, the operator must provision the host, firewall, DNS, trusted TLS certificate and renewal, strong unique secrets, durable encrypted off-host backups, access controls, and a monitoring/alerting destination. No production service or cloud resource is created here.

## Assessment 15 — architecture and incident readiness

- `docs/architecture/architecture-and-data-flow.md` captures service, request, analytics-job, and trust boundaries.
- `docs/operations/incident-response.md` defines triage, containment, recovery, communication, and a drill evidence checklist.
- `docs/operations/production-readiness-checklist.md` lists operator-owned configuration and restore/drill gates.
- Automated incident-path evidence is in task integration tests (stale `expectedVersion` returns `409`), activity tests (cross-tenant access is denied), analytics queue/worker tests (idempotency, retries, dead-letter recovery, restart recovery), SMTP failure tests, and attachment/webhook tenant/failure tests. These use controlled test doubles plus an isolated local Redis database; they are not a production incident drill.

## Validation boundary

Repository structure and workflow/config serialization were checked locally. GitHub Actions approval behavior, GHCR publication, SSH access, certificate issuance, DNS, backups on a production host, alert delivery, actual deployment, and a witnessed incident drill require owner-provisioned resources and cannot be verified from this repository alone. No commit or push was performed.
