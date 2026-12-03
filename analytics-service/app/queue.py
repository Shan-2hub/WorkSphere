import hashlib
import json
import os
import socket
import time
import uuid
from datetime import datetime, timezone
from urllib.parse import urlsplit, urlunsplit

import redis


REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")
REDIS_CONNECT_TIMEOUT_SECONDS = 10
REDIS_SOCKET_TIMEOUT_SECONDS = 10
QUEUE_KEY = "worksphere:jobs:queue"
PROCESSING_KEY = "worksphere:jobs:processing"
DEAD_LETTER_KEY = "worksphere:jobs:dead"
SCHEDULED_KEY = "worksphere:jobs:scheduled"
MAX_ATTEMPTS = int(os.getenv("JOB_MAX_ATTEMPTS", "3"))
JOB_TTL_SECONDS = 7 * 24 * 60 * 60
IDEMPOTENCY_TTL_SECONDS = 24 * 60 * 60

if MAX_ATTEMPTS < 1:
    raise ValueError("JOB_MAX_ATTEMPTS must be at least 1")

_ENQUEUE_SCRIPT = """
local existing = redis.call('GET', KEYS[2])
if existing then
    return existing
end
redis.call('SET', KEYS[2], ARGV[1], 'EX', ARGV[2])
redis.call('SET', ARGV[3], 'queued', 'EX', ARGV[4])
redis.call('LPUSH', KEYS[1], ARGV[5])
return ARGV[1]
"""

_RETRY_DEAD_LETTER_SCRIPT = """
local entries = redis.call('LRANGE', KEYS[1], 0, -1)
for _, raw in ipairs(entries) do
    local ok, job = pcall(cjson.decode, raw)
    if ok and job['job_id'] == ARGV[1] then
        redis.call('LREM', KEYS[1], 1, raw)
        job['attempts'] = 0
        job['last_error'] = nil
        local encoded = cjson.encode(job)
        redis.call('LPUSH', KEYS[2], encoded)
        redis.call('SET', KEYS[3], 'queued', 'EX', ARGV[2])
        redis.call('DEL', KEYS[4])
        return 1
    end
end
return 0
"""

_SCHEDULE_JOB_SCRIPT = """
local existing = redis.call('GET', KEYS[2])
if existing then
    return existing
end
redis.call('SET', KEYS[2], ARGV[1], 'EX', ARGV[2])
redis.call('SET', ARGV[3], 'scheduled', 'EX', ARGV[4])
redis.call('ZADD', KEYS[1], ARGV[5], ARGV[6])
return ARGV[1]
"""

_PROMOTE_DUE_JOBS_SCRIPT = """
local jobs = redis.call('ZRANGEBYSCORE', KEYS[1], '-inf', ARGV[1],
    'LIMIT', 0, ARGV[2])
local promoted = 0
for _, raw in ipairs(jobs) do
    local ok, job = pcall(cjson.decode, raw)
    if ok and redis.call('ZREM', KEYS[1], raw) == 1 then
        redis.call('LPUSH', KEYS[2], raw)
        redis.call('SET', 'worksphere:jobs:status:' .. job['job_id'],
            'queued', 'EX', ARGV[3])
        promoted = promoted + 1
    end
end
return promoted
"""

_CANCEL_TASK_REMINDERS_SCRIPT = """
local cancelled = 0
local scheduled = redis.call('ZRANGE', KEYS[1], 0, -1)
for _, raw in ipairs(scheduled) do
    local ok, job = pcall(cjson.decode, raw)
    if ok and job['type'] == 'reminder' and job['task_id'] == ARGV[1] then
        redis.call('ZREM', KEYS[1], raw)
        redis.call('SET', 'worksphere:jobs:status:' .. job['job_id'],
            'cancelled', 'EX', ARGV[2])
        if job['idempotency_key'] then
            redis.call('DEL', job['idempotency_key'])
        end
        cancelled = cancelled + 1
    end
end
for index = 2, 3 do
    local jobs = redis.call('LRANGE', KEYS[index], 0, -1)
    for _, raw in ipairs(jobs) do
        local ok, job = pcall(cjson.decode, raw)
        if ok and job['type'] == 'reminder' and job['task_id'] == ARGV[1] then
            redis.call('LREM', KEYS[index], 1, raw)
            redis.call('SET', 'worksphere:jobs:status:' .. job['job_id'],
                'cancelled', 'EX', ARGV[2])
            if job['idempotency_key'] then
                redis.call('DEL', job['idempotency_key'])
            end
            cancelled = cancelled + 1
        end
    end
end
return cancelled
"""

def get_redis():
    return redis.Redis.from_url(
        _redis_connection_url(),
        decode_responses=True,
        socket_connect_timeout=REDIS_CONNECT_TIMEOUT_SECONDS,
        socket_timeout=REDIS_SOCKET_TIMEOUT_SECONDS,
        health_check_interval=30,
    )


def _is_upstash_host(host: str | None) -> bool:
    return host is not None and (
        host == "upstash.io" or host.endswith(".upstash.io")
    )


def _redis_connection_url() -> str:
    parts = urlsplit(REDIS_URL)
    if parts.scheme == "redis" and _is_upstash_host(parts.hostname):
        return urlunsplit(parts._replace(scheme="rediss"))
    return REDIS_URL


def get_redis_failure_diagnostics(
    error: Exception,
) -> dict[str, str | int | bool]:
    try:
        parts = urlsplit(REDIS_URL)
        host = parts.hostname
        port = parts.port or 6379
        scheme = parts.scheme
        auth_configured = bool(parts.username or parts.password)
        connection_scheme = urlsplit(_redis_connection_url()).scheme
        tls_enabled = connection_scheme == "rediss"
    except ValueError:
        host = None
        port = 6379
        scheme = "invalid"
        connection_scheme = "invalid"
        auth_configured = False
        tls_enabled = False

    dns_status = "not_checked"
    if host:
        try:
            socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
            dns_status = "resolved"
        except (OSError, ValueError):
            dns_status = "failed"

    error_types = []
    current_error = error
    seen_errors = set()
    while current_error is not None and id(current_error) not in seen_errors:
        seen_errors.add(id(current_error))
        error_types.append(type(current_error).__name__)
        current_error = current_error.__cause__ or current_error.__context__

    return {
        "scheme": scheme,
        "connection_scheme": connection_scheme,
        "tls": tls_enabled,
        "auth_configured": auth_configured,
        "dns": dns_status,
        "error_types": "->".join(error_types),
        "connect_timeout_seconds": REDIS_CONNECT_TIMEOUT_SECONDS,
        "socket_timeout_seconds": REDIS_SOCKET_TIMEOUT_SECONDS,
    }


def _status_key(job_id: str) -> str:
    return f"worksphere:jobs:status:{job_id}"


def _result_key(job_id: str) -> str:
    return f"worksphere:jobs:result:{job_id}"


def _idempotency_key(key: str) -> str:
    digest = hashlib.sha256(key.encode("utf-8")).hexdigest()
    return f"worksphere:jobs:idempotency:{digest}"


def enqueue_analytics_job(
    tasks: list[dict],
    idempotency_key: str | None = None,
) -> str:
    client = get_redis()
    job_id = str(uuid.uuid4())
    job = {
        "job_id": job_id,
        "type": "analytics",
        "tasks": tasks,
        "attempts": 0,
    }
    key = idempotency_key or str(uuid.uuid4())

    return str(
        client.eval(
            _ENQUEUE_SCRIPT,
            2,
            QUEUE_KEY,
            _idempotency_key(key),
            job_id,
            IDEMPOTENCY_TTL_SECONDS,
            _status_key(job_id),
            JOB_TTL_SECONDS,
            json.dumps(job, separators=(",", ":")),
        )
    )


def enqueue_email_job(
    job_type: str,
    notification: dict,
    idempotency_key: str,
    run_at: datetime | None = None,
    task_id: str | None = None,
) -> str:
    if job_type not in {"notification", "reminder"}:
        raise ValueError("Unsupported email job type")
    if (job_type == "reminder") != (task_id is not None):
        raise ValueError("Reminder jobs require a task ID")

    client = get_redis()
    job_id = str(uuid.uuid4())
    redis_idempotency_key = _idempotency_key(idempotency_key)
    job = {
        "job_id": job_id,
        "type": job_type,
        "notification": notification,
        "idempotency_key": redis_idempotency_key,
        "attempts": 0,
    }
    if task_id is not None:
        job["task_id"] = task_id

    if run_at is not None:
        if run_at.tzinfo is None or run_at.utcoffset() is None:
            raise ValueError("Scheduled job time must include a timezone")
        scheduled_at = run_at.astimezone(timezone.utc).timestamp()
        if scheduled_at > time.time():
            return str(
                client.eval(
                    _SCHEDULE_JOB_SCRIPT,
                    2,
                    SCHEDULED_KEY,
                    redis_idempotency_key,
                    job_id,
                    IDEMPOTENCY_TTL_SECONDS,
                    _status_key(job_id),
                    JOB_TTL_SECONDS,
                    scheduled_at,
                    json.dumps(job, separators=(",", ":")),
                )
            )

    return str(
        client.eval(
            _ENQUEUE_SCRIPT,
            2,
            QUEUE_KEY,
            redis_idempotency_key,
            job_id,
            IDEMPOTENCY_TTL_SECONDS,
            _status_key(job_id),
            JOB_TTL_SECONDS,
            json.dumps(job, separators=(",", ":")),
        )
    )


def promote_due_jobs(client, limit: int = 100) -> int:
    if limit < 1:
        raise ValueError("Promotion limit must be positive")
    return int(
        client.eval(
            _PROMOTE_DUE_JOBS_SCRIPT,
            2,
            SCHEDULED_KEY,
            QUEUE_KEY,
            time.time(),
            limit,
            JOB_TTL_SECONDS,
        )
    )


def cancel_task_reminders(task_id: str) -> int:
    client = get_redis()
    return int(
        client.eval(
            _CANCEL_TASK_REMINDERS_SCRIPT,
            3,
            SCHEDULED_KEY,
            QUEUE_KEY,
            PROCESSING_KEY,
            task_id,
            JOB_TTL_SECONDS,
        )
    )


def get_job_status(job_id: str) -> dict | None:
    client = get_redis()
    status = client.get(_status_key(job_id))
    if status is None:
        return None

    result = client.get(_result_key(job_id)) if status == "completed" else None
    return {
        "job_id": job_id,
        "status": status,
        "data": json.loads(result) if result is not None else None,
    }


def list_dead_letter_jobs() -> list[dict]:
    jobs = []
    for raw in get_redis().lrange(DEAD_LETTER_KEY, 0, -1):
        try:
            job = json.loads(raw)
        except json.JSONDecodeError:
            continue
        jobs.append(
            {
                "job_id": job.get("job_id"),
                "attempts": job.get("attempts"),
                "last_error": job.get("last_error"),
            }
        )
    return jobs


def retry_dead_letter_job(job_id: str) -> bool:
    client = get_redis()
    retried = client.eval(
        _RETRY_DEAD_LETTER_SCRIPT,
        4,
        DEAD_LETTER_KEY,
        QUEUE_KEY,
        _status_key(job_id),
        f"worksphere:jobs:attempts:{job_id}",
        job_id,
        JOB_TTL_SECONDS,
    )
    return bool(retried)


def get_job_result(job_id: str):
    status = get_job_status(job_id)
    return status["data"] if status and status["status"] == "completed" else None
