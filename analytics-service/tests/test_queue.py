import json
from datetime import datetime, timedelta, timezone

from app import queue


def test_upstash_redis_url_enables_tls(monkeypatch):
    monkeypatch.setattr(
        queue,
        "REDIS_URL",
        "redis://default:placeholder@cache.example.upstash.io:6379/0",
    )

    client = queue.get_redis()

    assert client.connection_pool.connection_class.__name__ == "SSLConnection"


def test_local_redis_url_remains_plaintext(monkeypatch):
    monkeypatch.setattr(queue, "REDIS_URL", "redis://localhost:6379/0")

    client = queue.get_redis()

    assert client.connection_pool.connection_class.__name__ == "Connection"


def test_redis_failure_diagnostics_do_not_include_credentials(monkeypatch):
    secret = "placeholder-secret"
    monkeypatch.setattr(
        queue,
        "REDIS_URL",
        f"redis://default:{secret}@cache.example.upstash.io:6379/0",
    )
    monkeypatch.setattr(queue.socket, "getaddrinfo", lambda *args, **kwargs: [])

    diagnostics = queue.get_redis_failure_diagnostics(
        ConnectionError(secret)
    )

    assert diagnostics == {
        "scheme": "redis",
        "connection_scheme": "rediss",
        "tls": True,
        "auth_configured": True,
        "dns": "resolved",
        "error_types": "ConnectionError",
        "connect_timeout_seconds": 10,
        "socket_timeout_seconds": 10,
    }
    assert secret not in str(diagnostics)


class FakeRedis:
    def __init__(self):
        self.values = {}
        self.lists = {}
        self.sorted_sets = {}

    def eval(self, script, key_count, *args):
        keys = args[:key_count]
        argv = args[key_count:]

        if script == queue._ENQUEUE_SCRIPT:
            queue_key, idempotency_key = keys
            job_id, idempotency_ttl, status_key, job_ttl, raw_job = argv
            existing = self.values.get(idempotency_key)
            if existing:
                return existing
            self.values[idempotency_key] = job_id
            self.values[status_key] = "queued"
            self.lists.setdefault(queue_key, []).insert(0, raw_job)
            return job_id

        if script == queue._SCHEDULE_JOB_SCRIPT:
            scheduled_key, idempotency_key = keys
            job_id, _idempotency_ttl, status_key, _job_ttl, score, raw_job = argv
            existing = self.values.get(idempotency_key)
            if existing:
                return existing
            self.values[idempotency_key] = job_id
            self.values[status_key] = "scheduled"
            self.sorted_sets.setdefault(scheduled_key, {})[raw_job] = float(score)
            return job_id

        if script == queue._PROMOTE_DUE_JOBS_SCRIPT:
            scheduled_key, queue_key = keys
            now, limit, _job_ttl = argv
            scheduled = self.sorted_sets.setdefault(scheduled_key, {})
            due = sorted(
                (raw, score)
                for raw, score in scheduled.items()
                if score <= float(now)
            )[: int(limit)]
            for raw, _score in due:
                scheduled.pop(raw)
                job = json.loads(raw)
                self.lists.setdefault(queue_key, []).insert(0, raw)
                self.values[queue._status_key(job["job_id"])] = "queued"
            return len(due)

        if script == queue._CANCEL_TASK_REMINDERS_SCRIPT:
            scheduled_key, queue_key, processing_key = keys
            task_id, _job_ttl = argv
            cancelled = 0
            scheduled = self.sorted_sets.setdefault(scheduled_key, {})
            for raw in list(scheduled):
                job = json.loads(raw)
                if job.get("type") == "reminder" and job.get("task_id") == task_id:
                    scheduled.pop(raw)
                    self.values[queue._status_key(job["job_id"])] = "cancelled"
                    if job.get("idempotency_key"):
                        self.values.pop(job["idempotency_key"], None)
                    cancelled += 1
            for list_key in (queue_key, processing_key):
                for raw in list(self.lists.setdefault(list_key, [])):
                    job = json.loads(raw)
                    if job.get("type") == "reminder" and job.get("task_id") == task_id:
                        self.lists[list_key].remove(raw)
                        self.values[queue._status_key(job["job_id"])] = "cancelled"
                        if job.get("idempotency_key"):
                            self.values.pop(job["idempotency_key"], None)
                        cancelled += 1
            return cancelled

        if script == queue._RETRY_DEAD_LETTER_SCRIPT:
            dead_letter_key, queue_key, status_key, attempts_key = keys
            job_id, job_ttl = argv
            dead_letters = self.lists.setdefault(dead_letter_key, [])
            for raw in list(dead_letters):
                job = json.loads(raw)
                if job.get("job_id") == job_id:
                    dead_letters.remove(raw)
                    job["attempts"] = 0
                    job.pop("last_error", None)
                    self.lists.setdefault(queue_key, []).insert(
                        0, json.dumps(job)
                    )
                    self.values[status_key] = "queued"
                    self.values.pop(attempts_key, None)
                    return 1
            return 0

        raise AssertionError("Unexpected Redis script")

    def get(self, key):
        return self.values.get(key)

    def lrange(self, key, start, end):
        return self.lists.get(key, [])[start : end + 1 if end != -1 else None]


def test_enqueue_deduplicates_same_idempotency_key(monkeypatch):
    client = FakeRedis()
    monkeypatch.setattr(queue, "get_redis", lambda: client)

    first = queue.enqueue_analytics_job([], idempotency_key="submit-1")
    second = queue.enqueue_analytics_job([], idempotency_key="submit-1")

    assert first == second
    assert len(client.lists[queue.QUEUE_KEY]) == 1
    assert client.values[queue._status_key(first)] == "queued"


def test_job_status_includes_completed_result(monkeypatch):
    client = FakeRedis()
    monkeypatch.setattr(queue, "get_redis", lambda: client)
    job_id = "job-completed"
    client.values[queue._status_key(job_id)] = "completed"
    client.values[queue._result_key(job_id)] = '{"summary":{"total_tasks":2}}'

    assert queue.get_job_status(job_id) == {
        "job_id": job_id,
        "status": "completed",
        "data": {"summary": {"total_tasks": 2}},
    }


def test_dead_letter_retry_is_controlled_and_resets_attempts(monkeypatch):
    client = FakeRedis()
    monkeypatch.setattr(queue, "get_redis", lambda: client)
    job_id = "job-retry"
    client.lists[queue.DEAD_LETTER_KEY] = [
        json.dumps(
            {
                "job_id": job_id,
                "type": "analytics",
                "tasks": [],
                "attempts": 3,
                "last_error": "ValueError",
            }
        )
    ]
    client.values[f"worksphere:jobs:attempts:{job_id}"] = "3"

    assert queue.retry_dead_letter_job(job_id) is True
    assert client.lists[queue.DEAD_LETTER_KEY] == []
    assert client.values[queue._status_key(job_id)] == "queued"
    assert f"worksphere:jobs:attempts:{job_id}" not in client.values
    queued = json.loads(client.lists[queue.QUEUE_KEY][0])
    assert queued["attempts"] == 0
    assert "last_error" not in queued


def test_reminder_is_scheduled_and_promoted_when_due(monkeypatch):
    client = FakeRedis()
    monkeypatch.setattr(queue, "get_redis", lambda: client)
    run_at = datetime.now(timezone.utc) + timedelta(minutes=5)

    job_id = queue.enqueue_email_job(
        "reminder",
        {
            "recipient": "member@example.test",
            "subject": "Task reminder",
            "text": "A task is due soon",
        },
        "task-reminder-1",
        run_at=run_at,
        task_id="task-1",
    )

    assert client.values[queue._status_key(job_id)] == "scheduled"
    assert not client.lists.get(queue.QUEUE_KEY)

    monkeypatch.setattr(
        queue.time,
        "time",
        lambda: run_at.timestamp() + 1,
    )
    assert queue.promote_due_jobs(client) == 1
    assert client.values[queue._status_key(job_id)] == "queued"
    promoted = json.loads(client.lists[queue.QUEUE_KEY][0])
    assert promoted["type"] == "reminder"
    assert promoted["task_id"] == "task-1"


def test_task_reminder_cancellation_removes_scheduled_job(monkeypatch):
    client = FakeRedis()
    monkeypatch.setattr(queue, "get_redis", lambda: client)
    job_id = queue.enqueue_email_job(
        "reminder",
        {
            "recipient": "member@example.test",
            "subject": "Task reminder",
            "text": "A task is due soon",
        },
        "task-reminder-cancel",
        run_at=datetime.now(timezone.utc) + timedelta(days=1),
        task_id="task-cancel",
    )

    assert queue.cancel_task_reminders("task-cancel") == 1
    assert client.values[queue._status_key(job_id)] == "cancelled"
    assert client.sorted_sets[queue.SCHEDULED_KEY] == {}

    replacement_id = queue.enqueue_email_job(
        "reminder",
        {
            "recipient": "member@example.test",
            "subject": "Task reminder",
            "text": "A task due date changed",
        },
        "task-reminder-cancel",
        run_at=datetime.now(timezone.utc) + timedelta(days=2),
        task_id="task-cancel",
    )
    assert replacement_id != job_id
    assert len(client.sorted_sets[queue.SCHEDULED_KEY]) == 1
