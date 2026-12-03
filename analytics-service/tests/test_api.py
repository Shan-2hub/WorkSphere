from types import SimpleNamespace
import os

from fastapi.testclient import TestClient

from app.main import app


client = TestClient(app)


def test_health_endpoint():
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json()["status"] == "healthy"


def test_readiness_endpoint(monkeypatch):
    monkeypatch.setattr(
        "app.main.get_redis",
        lambda: SimpleNamespace(ping=lambda: True),
    )

    response = client.get("/ready")

    assert response.status_code == 200
    assert response.json()["status"] == "ready"


def test_readiness_fails_when_redis_is_unavailable(monkeypatch):
    class UnavailableRedis:
        def ping(self):
            raise ConnectionError("internal connection detail")

    monkeypatch.setattr("app.main.get_redis", lambda: UnavailableRedis())

    response = client.get("/ready")

    assert response.status_code == 503
    assert response.json() == {"detail": "Redis unavailable"}


def test_readiness_logs_safe_redis_diagnostics(monkeypatch, caplog):
    from app import queue

    secret = "placeholder-secret"
    monkeypatch.setattr(
        queue,
        "REDIS_URL",
        f"redis://default:{secret}@cache.example.upstash.io:6379/0",
    )
    monkeypatch.setattr(queue.socket, "getaddrinfo", lambda *args, **kwargs: [])

    class UnavailableRedis:
        def ping(self):
            raise ConnectionError(secret)

    monkeypatch.setattr("app.main.get_redis", lambda: UnavailableRedis())

    response = client.get("/ready")

    assert response.status_code == 503
    assert "connection_scheme=rediss" in caplog.text
    assert "tls=True" in caplog.text
    assert "dns=resolved" in caplog.text
    assert "error_types=ConnectionError" in caplog.text
    assert secret not in caplog.text


def test_analytics_requires_authentication(monkeypatch):
    monkeypatch.setenv("ANALYTICS_SERVICE_TOKEN", "test-secret")

    response = client.post(
        "/api/v1/analytics/tasks",
        json={"tasks": []},
    )

    assert response.status_code == 401


def test_analytics_accepts_valid_token(monkeypatch):
    monkeypatch.setenv("ANALYTICS_SERVICE_TOKEN", "test-secret")

    response = client.post(
        "/api/v1/analytics/tasks",
        headers={"X-Service-Token": "test-secret"},
        json={"tasks": []},
    )

    assert response.status_code == 200
    assert response.json()["data"]["summary"]["total_tasks"] == 0


def test_analytics_rejects_invalid_token(monkeypatch):
    monkeypatch.setenv("ANALYTICS_SERVICE_TOKEN", "test-secret")

    response = client.post(
        "/api/v1/analytics/tasks",
        headers={"X-Service-Token": "wrong-secret"},
        json={"tasks": []},
    )

    assert response.status_code == 401


def test_analytics_rejects_non_finite_estimate(monkeypatch):
    monkeypatch.setenv("ANALYTICS_SERVICE_TOKEN", "test-secret")

    response = client.post(
        "/api/v1/analytics/tasks",
        content=(
            '{"tasks":[{"task_id":"T1","project_id":"P1","status":"TODO",'
            '"created_at":"2026-12-01T00:00:00Z","estimate_hours":"inf"}]}'
        ),
        headers={
            "X-Service-Token": "test-secret",
            "Content-Type": "application/json",
        },
    )

    assert response.status_code == 422


def test_job_submission_accepts_idempotency_key(monkeypatch):
    monkeypatch.setenv("ANALYTICS_SERVICE_TOKEN", "test-secret")
    monkeypatch.setattr(
        "app.main.enqueue_analytics_job",
        lambda tasks, idempotency_key=None: "job-123",
    )

    response = client.post(
        "/api/v1/jobs/analytics",
        headers={
            "X-Service-Token": "test-secret",
            "Idempotency-Key": "request-123",
        },
        json={"tasks": []},
    )

    assert response.status_code == 200
    assert response.json()["job_id"] == "job-123"


def test_job_submission_rejects_oversized_idempotency_key(monkeypatch):
    monkeypatch.setenv("ANALYTICS_SERVICE_TOKEN", "test-secret")

    response = client.post(
        "/api/v1/jobs/analytics",
        headers={
            "X-Service-Token": "test-secret",
            "Idempotency-Key": "x" * 201,
        },
        json={"tasks": []},
    )

    assert response.status_code == 400


def test_job_status_returns_not_found_for_unknown_id(monkeypatch):
    monkeypatch.setenv("ANALYTICS_SERVICE_TOKEN", "test-secret")
    monkeypatch.setattr("app.main.get_job_status", lambda job_id: None)

    response = client.get(
        "/api/v1/jobs/analytics/unknown",
        headers={"X-Service-Token": "test-secret"},
    )

    assert response.status_code == 404


def test_job_submission_returns_safe_error_when_redis_fails(monkeypatch):
    monkeypatch.setenv("ANALYTICS_SERVICE_TOKEN", "test-secret")

    def fail_to_enqueue(tasks, idempotency_key=None):
        raise ConnectionError("private connection detail")

    monkeypatch.setattr("app.main.enqueue_analytics_job", fail_to_enqueue)

    response = client.post(
        "/api/v1/jobs/analytics",
        headers={"X-Service-Token": "test-secret"},
        json={"tasks": []},
    )

    assert response.status_code == 503
    assert response.json() == {"detail": "Could not enqueue job"}


def test_notification_job_requires_service_authentication(monkeypatch):
    monkeypatch.setenv("ANALYTICS_SERVICE_TOKEN", "test-secret")

    response = client.post(
        "/api/v1/jobs/notifications",
        json={
            "recipient": "member@example.test",
            "subject": "Task assigned",
            "text": "A task was assigned to you",
        },
    )

    assert response.status_code == 401


def test_notification_job_validates_and_queues_email(monkeypatch):
    monkeypatch.setenv("ANALYTICS_SERVICE_TOKEN", "test-secret")
    monkeypatch.setattr(
        "app.main.enqueue_email_job",
        lambda *args, **kwargs: "notification-123",
    )

    response = client.post(
        "/api/v1/jobs/notifications",
        headers={
            "X-Service-Token": "test-secret",
            "Idempotency-Key": "task-notification-1",
        },
        json={
            "recipient": "member@example.test",
            "subject": "Task assigned",
            "text": "A task was assigned to you",
        },
    )

    assert response.status_code == 200
    assert response.json() == {
        "success": True,
        "job_id": "notification-123",
        "status": "queued",
    }


def test_reminder_requires_timezone_and_supports_cancellation(monkeypatch):
    monkeypatch.setenv("ANALYTICS_SERVICE_TOKEN", "test-secret")
    headers = {"X-Service-Token": "test-secret"}
    invalid = client.post(
        "/api/v1/jobs/reminders",
        headers=headers,
        json={
            "task_id": "task-1",
            "recipient": "member@example.test",
            "subject": "Due reminder",
            "text": "A task is due soon",
            "run_at": "2026-12-03T10:00:00",
        },
    )
    assert invalid.status_code == 422

    monkeypatch.setattr("app.main.cancel_task_reminders", lambda task_id: 2)
    cancelled = client.delete(
        "/api/v1/jobs/reminders/task-1",
        headers=headers,
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["cancelled"] == 2
