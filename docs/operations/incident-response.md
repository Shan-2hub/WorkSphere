# Incident response and operational drill

## Principles

- Protect people and customer data first. Prefer reversible containment, preserve useful logs, and do not post secrets or personal data in issues/chat.
- Record UTC timestamps, incident lead, scope, decisions, and verification evidence. Do not delete logs or change production data while investigating unless needed to contain immediate harm.
- Escalate promptly to the service owner and affected stakeholders using the organization's approved contact channels. This repository does not define or provide those external contacts.

## Severity guide

- **SEV-1:** suspected credential compromise, cross-organization data exposure, confirmed unauthorized access, or complete production outage.
- **SEV-2:** significant service degradation, unavailable core workflows, likely data loss, or a security issue with limited confirmed scope.
- **SEV-3:** isolated defect with a workaround and no evidence of unauthorized access or persistent data impact.

When uncertain, treat suspected security exposure as SEV-1 until scope is established.

## Response sequence

1. **Declare and assign.** Open a restricted incident record. Name an incident lead, technical responder, communications owner, and scribe. Capture detection time, affected service/tenant scope, and initial impact.
2. **Triage safely.** Check reverse-proxy, API, frontend, analytics/worker, PostgreSQL, Redis, and host health/logs. Correlate request IDs and UTC times. Preserve a minimal, access-controlled evidence set; scrub tokens, passwords, payload PII, and invitation tokens.
3. **Contain.** For suspected secret exposure, restrict access and rotate the affected credential through the approved secrets process. For abusive traffic, use the proxy/network control. For data corruption, stop writes and preserve a pre-recovery copy. Do not disable auth or expose private services as a workaround.
4. **Recover.** Select a reviewed known-good revision, or restore from a verified backup to a controlled environment first. Follow the operator procedure in `production-readiness-checklist.md` and the scripts under `infrastructure/production/scripts/`. Check migrations and compatibility before restoring or rolling back code.
5. **Verify.** Check endpoint health/readiness, sign-in, a synthetic organization/project/task flow, tenant isolation, queue processing, logs, and monitoring. Confirm no secrets are in output.
6. **Communicate and close.** Share impact, current status, mitigation, and next update time through approved channels. Close only after the owner accepts recovery and monitoring remains stable. Schedule a blameless review and track actions with owners/dates.

## Rollback cautions

- Use `.github/workflows/rollback-template.yml` only after a production Environment reviewer approves it and the operator selects a previously validated ref.
- The workflow redeploys code only; it does not reverse database migrations or restore application data. Review migration compatibility first.
- Database restore is destructive. Require explicit `RESTORE_CONFIRM=OVERWRITE`, a known-good backup, a maintenance window, and an isolated restore rehearsal. Never overwrite the only copy of the current database.

## Tabletop drill and evidence checklist

Run a tabletop exercise before production readiness and periodically afterward. Use synthetic data and a non-production environment for recovery tests.

- [ ] Drill date/time (UTC), facilitator, participants, incident lead, and declared severity recorded.
- [ ] Scenario and assumed detection signal recorded (for example: API health failure, stale analytics queue, suspected token leak, or restore request).
- [ ] Initial triage and containment decisions documented with timestamps and decision owners.
- [ ] Correct service health/log checks captured as sanitized evidence; no credentials or user data retained.
- [ ] Owner-approved escalation/communication path tested; audience and next-update cadence recorded.
- [ ] Recovery/rollback decision records the exact code ref and migration compatibility check.
- [ ] Restore drill identifies backup timestamp, checksum, isolated target, duration, and data-integrity verification.
- [ ] Post-recovery synthetic user flow and organization-scope checks pass.
- [ ] Monitoring alert/acknowledgement and final clear state captured.
- [ ] Lessons, follow-up actions, owners, target dates, and approval recorded.

Store evidence in the organization's restricted incident system, not in this Git repository. Attach only sanitized test output to assessment submissions.
