# WorkSphere architecture and data flow

## Service architecture

```mermaid
flowchart LR
  Browser[Browser] -->|HTTPS in a configured deployment| Proxy[Reverse proxy / TLS termination]
  Proxy -->|Web requests| Web[Next.js frontend]
  Web -->|JSON API /api/v1| API[Express API]
  API -->|Prisma over PostgreSQL| DB[(PostgreSQL)]
  Client[Trusted analytics API client] -->|HTTP + X-Service-Token| Analytics[FastAPI analytics API]
  Analytics -->|Enqueue / poll| Redis[(Redis)]
  Worker[Analytics worker] -->|Consume jobs / store results| Redis
  Proxy -. optional health probes .-> Monitor[Monitoring / blackbox probes]
  API -. health endpoint .-> Monitor
```

The local Compose stack exposes web, API, and analytics ports for development. The example production stack keeps application and data services on a private Docker network and publishes only the reverse proxy. It is a template, not an installed or cloud-hosted environment.

## Request and data flow

```mermaid
sequenceDiagram
  participant U as User/browser
  participant F as Next.js
  participant A as Express API
  participant D as PostgreSQL
  participant N as FastAPI analytics
  participant R as Redis
  participant W as Analytics worker
  participant C as Trusted analytics client
  U->>F: Sign in / select organization
  F->>A: HTTPS JSON request with access token
  A->>A: Authenticate and authorize organization scope
  A->>D: Read or persist organization/project/task records
  D-->>A: Scoped result
  A-->>F: success/message/data response
  F-->>U: Render selected organization data
  C->>N: Analytics request with X-Service-Token
  N->>R: Enqueue job
  W->>R: Consume job, persist result
  C->>N: Poll job result with X-Service-Token
  N->>R: Read job result
  N-->>C: Analytics result/status
```

### Trust and data boundaries

- The Express API validates JWT access tokens and applies organization-scoped service logic. Do not treat a client-supplied organization, project, or task identifier as authorization.
- Analytics routes accept `X-Service-Token`; protect that credential as a server-side secret. Do not put it in browser code, Postman shared/public workspaces, or logs.
- PostgreSQL contains application records and Redis holds analytics queue/results. Restrict network reachability and access to both datastores.
- The production reverse proxy example terminates TLS and forwards web/API traffic on the internal network. DNS, certificate issuance/renewal, host firewalling, backups, and monitoring must be configured by the operator.
