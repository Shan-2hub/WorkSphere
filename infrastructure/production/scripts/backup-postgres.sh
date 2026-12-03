#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
COMPOSE_FILE="$ROOT_DIR/infrastructure/production/compose.production.example.yml"
ENV_FILE="${ENV_FILE:-$ROOT_DIR/infrastructure/production/.env.production}"
BACKUP_DIR="${BACKUP_DIR:-$ROOT_DIR/../worksphere-backups}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing environment file: $ENV_FILE" >&2
  exit 1
fi

umask 077
mkdir -p "$BACKUP_DIR"
backup_file="$BACKUP_DIR/worksphere-postgres-$(date -u +%Y%m%dT%H%M%SZ).dump"

if ! docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" exec -T postgres \
  sh -ec 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$backup_file"; then
  rm -f "$backup_file"
  echo "PostgreSQL backup failed" >&2
  exit 1
fi

if [[ ! -s "$backup_file" ]]; then
  rm -f "$backup_file"
  echo "Backup command produced an empty file" >&2
  exit 1
fi

echo "Created PostgreSQL custom-format backup: $backup_file"
echo "Copy it to encrypted off-host storage and verify with a test restore."
