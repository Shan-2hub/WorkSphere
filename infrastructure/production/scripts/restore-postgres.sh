#!/usr/bin/env bash
set -euo pipefail

if [[ "${RESTORE_CONFIRM:-}" != "OVERWRITE" ]]; then
  echo "Set RESTORE_CONFIRM=OVERWRITE to acknowledge that this replaces database contents." >&2
  exit 2
fi

backup_file="${1:-}"
if [[ -z "$backup_file" || ! -s "$backup_file" ]]; then
  echo "Usage: RESTORE_CONFIRM=OVERWRITE $0 /absolute/path/to/worksphere-postgres-*.dump" >&2
  exit 2
fi

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
COMPOSE_FILE="$ROOT_DIR/infrastructure/production/compose.production.example.yml"
ENV_FILE="${ENV_FILE:-$ROOT_DIR/infrastructure/production/.env.production}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing environment file: $ENV_FILE" >&2
  exit 1
fi

compose=(docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE")
"${compose[@]}" stop frontend backend analytics worker
"${compose[@]}" exec -T postgres sh -ec \
  'pg_restore --exit-on-error --clean --if-exists --no-owner --role="$POSTGRES_USER" -U "$POSTGRES_USER" -d "$POSTGRES_DB"' \
  < "$backup_file"
"${compose[@]}" up -d

echo "Restore command completed. Verify health, application data, and logs before reopening traffic."
