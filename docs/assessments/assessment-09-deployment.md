# Assessment 09 — Containerized deployment

## Local stack

The root `docker-compose.yml` runs the Next.js frontend, Express API, FastAPI
analytics service, background worker, PostgreSQL, Redis, RustFS-compatible
object storage, and Mailpit. The database, cache, storage, and application
services use a private bridge network; published development ports bind to
loopback. PostgreSQL, Redis, and object storage use named persistent volumes.
Service health checks gate application startup where dependencies are required.

The frontend, backend, and Python service use multi-stage Dockerfiles and
non-root runtime users. The worker reuses the analytics service image and runs
as its non-root runtime user. Database and cache images retain their vendor
entrypoints and health checks.

## Production and staging templates

`infrastructure/production/compose.production.example.yml` is an operator
template, not a live deployment. It keeps PostgreSQL, Redis, analytics, and the
worker on an internal network; the backend joins that network and the ingress
network, while the reverse proxy and frontend use ingress. Database and Redis
data use persistent volumes. The example expects a protected host environment
file, external S3-compatible storage, an SMTP provider, domain DNS, and a
provisioned TLS certificate.

The backend and worker join a separate egress network to reach the configured
SMTP and S3 providers. The ingress network is only for the reverse proxy,
frontend, and API. The production workflow sets
`COMPOSE_PROJECT_NAME=worksphere-production`; staging uses
`worksphere-staging`. This keeps their default networks and persistent volumes
separate even when both use the same host and Compose file. Configure distinct
environment files and secrets for each deployment.

## Validation

Run from PowerShell:

```powershell
Set-Location C:\WorkSphere
docker compose --env-file .env.example config --quiet
docker compose --env-file .env.example build backend frontend analytics-service worker
docker compose --env-file infrastructure\production\.env.production.example -f infrastructure\production\compose.production.example.yml config --quiet
docker compose --env-file infrastructure\production\.env.production.example -f infrastructure\production\compose.production.example.yml -f infrastructure\monitoring\compose.monitoring.example.yml config --quiet
```

Compose validation and image builds do not deploy services. Production host
provisioning, TLS/DNS, backup restore tests, and live provider checks require
operator-managed infrastructure and are not claimed as completed here.
