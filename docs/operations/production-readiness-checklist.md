# Local production template: operator checklist

This is a deployment template, not a record that production has been provisioned.

## Before starting

- [ ] Select an operator-managed host with supported Docker Engine/Compose, patching, access controls, disk monitoring, and tested recovery access.
- [ ] Create DNS A/AAAA records for the chosen domain; restrict inbound host firewall rules to required ports 80/443 and controlled administration.
- [ ] Issue a trusted TLS certificate and test renewal; set the matching domain in `nginx.conf.example`, `DOMAIN`, `PUBLIC_ORIGIN`, and `PUBLIC_API_BASE_URL`.
- [ ] Create `infrastructure/production/.env.production` from the example on the host only; use long unique secrets and restrict file permissions (for example `chmod 600`). Never commit it.
- [ ] Use URL-safe random values for PostgreSQL and Redis passwords in the sample connection URLs, or encode special characters correctly. Keep `JWT_ACCESS_SECRET` and `ANALYTICS_SERVICE_TOKEN` independent.
- [ ] Confirm the frontend build receives the correct public API URL. `NEXT_PUBLIC_API_URL` is embedded during the image build and requires rebuilding after URL changes.
- [ ] Review image base tags, dependency updates, build provenance, migration behavior, host capacity, log retention, and security policy before use.
- [ ] Configure the GitHub `production` Environment with required reviewers, trusted deployment branch/tag policy, secrets, and `DEPLOY_PATH`. Provision restricted SSH access and pinned host keys; the host needs read-only access to fetch the repository revision.
- [ ] Decide where encrypted off-host PostgreSQL backups will be retained, who can restore them, and retention/RPO/RTO targets.
- [ ] Configure the monitoring overlay in `infrastructure/monitoring/`; replace example probe hosts and protect Prometheus administration. Set an alert receiver outside the host.

## Start and verify

From the deployed repository root on the host, after setting up `infrastructure/production/.env.production`, the certificate and matching Nginx config:

```sh
docker compose --env-file infrastructure/production/.env.production \
  -f infrastructure/production/compose.production.example.yml config
docker compose --env-file infrastructure/production/.env.production \
  -f infrastructure/production/compose.production.example.yml up -d --build
docker compose --env-file infrastructure/production/.env.production \
  -f infrastructure/production/compose.production.example.yml ps
```

Confirm HTTPS certificate validity, frontend availability, `/api/v1/health`, service logs, authentication, and a synthetic tenant-scoped create/read flow. Confirm PostgreSQL/Redis are not published to host ports. Enroll the operator host and alert path in monitoring only after secure access is verified.

## Backup, restore, rollback

- Schedule `infrastructure/production/scripts/backup-postgres.sh` using an operator-managed scheduler. Encrypt and copy backup files off-host; the script intentionally does not configure retention or off-site storage.
- Invoke the backup script with Bash from the repository root, for example `bash infrastructure/production/scripts/backup-postgres.sh`.
- Verify archive integrity and perform regular isolated restore drills. Record the measured backup age, restore time, and checksums outside the application repository.
- For data recovery, stop writes and use `RESTORE_CONFIRM=OVERWRITE bash infrastructure/production/scripts/restore-postgres.sh /absolute/path/to/backup.dump`; validate before exposing traffic. Never test restore against the only live database.
- Code rollback uses a reviewed known-good revision via the gated workflow. It is not a schema rollback. Confirm old code works with the current schema or restore data only under an approved recovery plan.

To add endpoint probes after replacing the example hosts and protecting the administration UI, start the monitoring overlay alongside the application:

```sh
docker compose --env-file infrastructure/production/.env.production \
  -f infrastructure/production/compose.production.example.yml \
  -f infrastructure/monitoring/compose.monitoring.example.yml up -d
```

## Operational limits

- The example deployment has one host and local named volumes; it is not highly available. Disk loss can affect database, Redis, and monitoring data.
- PostgreSQL contains durable application records and is covered by the provided backup/restore scripts. Redis uses AOF and a local volume for analytics jobs/results, but is not included in the PostgreSQL dump; define whether pending analytics work should be recreated after Redis loss.
- The monitoring example probes externally reachable HTTP endpoints; it does not provide application metrics, trace collection, alert delivery, or on-call coverage.
- Certificate renewal, host hardening, backup encryption/retention, secret rotation, private SSH/Git access, service capacity, incident contacts, and DNS are operator-owned.
