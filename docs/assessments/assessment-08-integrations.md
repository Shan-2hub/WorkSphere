# Assessment 08 — Integrations

## Scope and status

This assessment adds three backend integration paths:

1. Configurable organization-invitation email delivery over SMTP.
2. Binary task attachments persisted in S3-compatible object storage and indexed by the existing `Attachment` model.
3. An HMAC-signed, idempotent inbound webhook endpoint with organization-scoped event persistence.

The local stack uses Mailpit as an isolated SMTP inbox and RustFS as a MinIO-compatible S3 object store. No external email account, cloud bucket, or production credential is included. WorkSphere has no billing plans, so a payment provider is out of scope.

## Invitation email

`POST /api/v1/organizations/:organizationId/invitations` continues to create invitations using the existing authorization rules. If email delivery is enabled, it sends the invitee a message with the configured acceptance URL and token. The response includes `emailDelivery`, which is `sent`, `failed`, or `disabled`.

Configuration:

| Environment variable | Purpose |
| --- | --- |
| `EMAIL_PROVIDER` | `smtp` or `disabled` (default when unset) |
| `SMTP_HOST`, `SMTP_PORT` | SMTP server address |
| `SMTP_SECURE` | Set to `true` for implicit TLS |
| `SMTP_USER`, `SMTP_PASSWORD` | Optional SMTP credentials; set both or neither |
| `EMAIL_FROM` | Sender address |
| `INVITATION_ACCEPT_URL` | Application URL to which the token is added as a query parameter |

SMTP connection, greeting, and socket timeouts are bounded. Email errors do not roll back a created invitation; they are reported as `emailDelivery: "failed"` so operators can handle delivery separately. Tokens and provider credentials are not logged. The authenticated acceptance API is `POST /api/v1/invitations/accept`. The
frontend route at `/invitations/accept?token=...` submits the invitation token.
If the invitee is not signed in, it offers sign-in or registration and returns
them to the invitation. Acceptance requires an account whose email matches the
invited address.

The Compose profile defaults the backend SMTP target to Mailpit. View captured messages at `http://localhost:8025`; messages are not delivered to real inboxes.
The production Compose template requires an SMTP host, sender, invitation URL,
and S3/webhook settings from the protected host environment. Configure a
production mail provider and rotate the webhook signing secret independently
of the analytics service token.

## Task attachments

The attachment API is mounted below the existing organization/project/task routes:

- `POST /api/v1/organizations/:organizationId/projects/:projectId/tasks/:taskId/attachments`
- `GET /api/v1/organizations/:organizationId/projects/:projectId/tasks/:taskId/attachments`
- `GET /api/v1/organizations/:organizationId/projects/:projectId/tasks/:taskId/attachments/:attachmentId`
- `DELETE /api/v1/organizations/:organizationId/projects/:projectId/tasks/:taskId/attachments/:attachmentId`

Upload the raw file body with `Content-Type` and `X-File-Name` headers. The API accepts files up to 10 MiB, validates route identifiers, filename and media type, and requires organization membership. Auditors may list or download attachments, but cannot upload or delete them. A task must belong to both route organization and project; attachment lookups and deletes additionally include organization and task IDs. Downloads are buffered in memory (up to the 10 MiB limit) and returned with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`; storage keys are never returned.

Objects use generated keys namespaced by organization and task (`organizationId/taskId/randomId`). The API stores only attachment metadata in PostgreSQL. If metadata creation fails after object upload, it attempts to remove the orphaned object. Object operations have a bounded timeout; storage failures return `502`. S3 and PostgreSQL cannot share an atomic transaction, so storage cleanup failures must be monitored and reconciled.

Configuration is environment-only:

| Environment variable | Purpose |
| --- | --- |
| `S3_ENDPOINT` | S3-compatible service URL |
| `S3_REGION` | Signing region; defaults to `us-east-1` |
| `S3_BUCKET` | Bucket name; created on first upload if missing |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Object-store credentials |

Compose connects the API to local RustFS using the standard S3 API. Its persisted data is in the `worksphere_object_storage_data` volume.
The production Compose template expects an operator-provisioned S3-compatible
endpoint and credentials; it does not deploy an object store or include
credentials in the repository. Use a private bucket with encryption and
retention policies appropriate to the deployment.

## Signed webhook

`POST /api/v1/webhooks/events` accepts an `application/json` body up to 64 KiB. It uses the exact raw request bytes for HMAC-SHA256 verification against `WEBHOOK_SIGNING_SECRET`. Send the lowercase hexadecimal digest in `X-WorkSphere-Signature`; no bearer login is used for this provider callback.

The currently supported event shape is:

```json
{
  "eventId": "provider-unique-event-id",
  "type": "organization.integration.ping",
  "organizationId": "organization-id",
  "data": { "source": "example" }
}
```

Unknown fields and event types are rejected. The organization must exist. The provider/event ID pair has a database uniqueness constraint, and the event plus organization activity entry are recorded transactionally. A repeat with the same tenant and type returns `200` with `duplicate: true`; reuse of an ID for a different tenant or event returns `409`. Invalid signatures return `401`, malformed payloads return `400`, missing configuration returns `503`, and transient processing failures return retryable `503` responses.

This is a minimal signed provider callback, not a connection to a named third-party vendor. Configure and rotate the signing secret through the deployment environment; never put it in source control or webhook payloads.

## Local setup

PowerShell example; choose and keep the values private to your local shell. These variables are required by Compose and are not written to files:

```powershell
$env:S3_ACCESS_KEY_ID = "choose-a-local-storage-user"
$storageBytes = New-Object byte[] 32
$webhookBytes = New-Object byte[] 32
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($storageBytes)
$rng.GetBytes($webhookBytes)
$env:S3_SECRET_ACCESS_KEY = [Convert]::ToBase64String($storageBytes)
$env:WEBHOOK_SIGNING_SECRET = [Convert]::ToBase64String($webhookBytes)
$rng.Dispose()
$env:INVITATION_ACCEPT_URL = "http://localhost:3000/invitations/accept"
docker compose up --build
```

The RustFS console is available at `http://localhost:9001`. Use the S3 access key and secret from the current shell. The API creates the configured attachments bucket at first upload. Mailpit's inbox UI is at `http://localhost:8025`.

The first backend container startup applies Prisma migrations before serving requests. For local non-container development, configure the same S3, SMTP, and webhook environment variables in the process environment and run:

```powershell
Set-Location backend
npm ci
npx prisma generate
npx prisma migrate deploy
npm run dev
```

Example raw upload:

```powershell
curl.exe -X POST "http://localhost:4000/api/v1/organizations/ORG/projects/PROJECT/tasks/TASK/attachments" `
  -H "Authorization: Bearer ACCESS_TOKEN" `
  -H "Content-Type: application/pdf" `
  -H "X-File-Name: plan.pdf" `
  --data-binary "@plan.pdf"
```

## Validation

The integration tests cover successful attachment storage and retrieval, malformed file metadata, cross-tenant authorization, storage failure, valid signed webhook processing, invalid signatures, idempotent duplicate delivery, unknown tenant rejection, retryable persistence failure, and SMTP configuration/provider failure.

Run the focused checks from `backend`:

```powershell
npm run typecheck
npm test -- src/modules/attachments/attachment.integration.test.ts src/modules/webhooks/webhook.integration.test.ts src/integrations/email.service.test.ts
npm test -- --maxWorkers=1
```

The full suite is run with one worker because the existing integration tests share a database and reuse seeded accounts. For CI or a local test database, apply migrations to the test database before running database integration tests. No production SMTP or storage credentials are required by the test suite.
