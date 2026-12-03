import json

from app import worker
from app.queue import DEAD_LETTER_KEY, PROCESSING_KEY, QUEUE_KEY


class FakePipeline:
    def __init__(self, client):
        self.client = client
        self.operations = []

    def set(self, key, value, ex=None):
        self.operations.append(("set", key, value))
        return self

    def lrem(self, key, count, value):
        self.operations.append(("lrem", key, count, value))
        return self

    def delete(self, key):
        self.operations.append(("delete", key))
        return self

    def execute(self):
        for operation in self.operations:
            name, *args = operation
            getattr(self.client, name)(*args)


class FakeRedis:
    def __init__(self):
        self.values = {}
        self.lists = {}

    def exists(self, key):
        return key in self.values

    def get(self, key):
        return self.values.get(key)

    def set(self, key, value, ex=None):
        self.values[key] = value

    def delete(self, key):
        self.values.pop(key, None)

    def pipeline(self, transaction=True):
        return FakePipeline(self)

    def lrem(self, key, count, value):
        values = self.lists.setdefault(key, [])
        removed = 0
        while value in values and (count == 0 or removed < count):
            values.remove(value)
            removed += 1
        return removed

    def lpush(self, key, value):
        self.lists.setdefault(key, []).insert(0, value)

    def rpush(self, key, value):
        self.lists.setdefault(key, []).append(value)

    def rpoplpush(self, source, destination):
        values = self.lists.setdefault(source, [])
        if not values:
            return None
        value = values.pop()
        self.lists.setdefault(destination, []).insert(0, value)
        return value

    def eval(self, script, key_count, *args):
        keys = args[:key_count]
        argv = args[key_count:]

        if script == worker._MALFORMED_JOB_SCRIPT:
            self.lrem(keys[0], 1, argv[0])
            self.rpush(keys[1], argv[1])
            return 1

        if script == worker._FAIL_JOB_SCRIPT:
            processing, queue, dead_letter, status_key, attempts_key = keys
            raw_job, reason, _ttl, max_attempts = argv
            attempts = int(self.values.get(attempts_key, 0)) + 1
            self.values[attempts_key] = str(attempts)
            job = json.loads(raw_job)
            job["attempts"] = attempts
            job["last_error"] = reason
            encoded = json.dumps(job)
            self.lrem(processing, 1, raw_job)

            if attempts >= int(max_attempts):
                self.rpush(dead_letter, encoded)
                self.values[status_key] = "failed"
            else:
                self.lpush(queue, encoded)
                self.values[status_key] = "queued"
            return attempts

        raise AssertionError("Unexpected Redis script")


def test_worker_completes_job_atomically_and_is_idempotent(monkeypatch):
    client = FakeRedis()
    job = {
        "job_id": "job-success",
        "type": "analytics",
        "tasks": [],
        "attempts": 0,
    }
    raw_job = json.dumps(job)
    client.lists[PROCESSING_KEY] = [raw_job]

    worker.process_job(client, raw_job)

    assert client.values["worksphere:jobs:status:job-success"] == "completed"
    assert json.loads(client.values["worksphere:jobs:result:job-success"])[
        "summary"
    ]["total_tasks"] == 0
    assert client.lists[PROCESSING_KEY] == []

    client.values["worksphere:jobs:done:job-success"] = "1"
    client.lists[PROCESSING_KEY] = [raw_job]
    monkeypatch.setattr(
        worker,
        "calculate_analytics",
        lambda _tasks: (_ for _ in ()).throw(AssertionError("reprocessed")),
    )

    worker.process_job(client, raw_job)

    assert client.lists[PROCESSING_KEY] == []
    assert client.values["worksphere:jobs:status:job-success"] == "completed"


def test_worker_retries_then_dead_letters_permanent_failure(monkeypatch):
    monkeypatch.setattr(worker, "MAX_ATTEMPTS", 2)
    client = FakeRedis()
    job = {
        "job_id": "job-failure",
        "type": "unsupported",
        "tasks": [],
        "attempts": 0,
    }
    raw_job = json.dumps(job)
    client.lists[PROCESSING_KEY] = [raw_job]

    worker.process_job(client, raw_job)

    assert client.values["worksphere:jobs:status:job-failure"] == "queued"
    retry_job = client.lists[QUEUE_KEY].pop()
    client.lists[PROCESSING_KEY].append(retry_job)

    worker.process_job(client, retry_job)

    assert client.values["worksphere:jobs:status:job-failure"] == "failed"
    assert len(client.lists[DEAD_LETTER_KEY]) == 1
    dead_letter = json.loads(client.lists[DEAD_LETTER_KEY][0])
    assert dead_letter["last_error"] == "ValueError"
    assert "tasks" in dead_letter


def test_worker_recovers_unfinished_jobs_after_restart():
    client = FakeRedis()
    client.lists[PROCESSING_KEY] = ["job-a", "job-b"]

    recovered = worker.recover_unfinished_jobs(client)

    assert recovered == 2
    assert client.lists[PROCESSING_KEY] == []
    assert client.lists[QUEUE_KEY] == ["job-a", "job-b"]


def test_worker_moves_malformed_envelopes_to_dead_letter():
    client = FakeRedis()
    raw_job = "not-json"
    client.lists[PROCESSING_KEY] = [raw_job]

    worker.process_job(client, raw_job)

    assert client.lists[PROCESSING_KEY] == []
    dead_letter = json.loads(client.lists[DEAD_LETTER_KEY][0])
    assert dead_letter["last_error"] == "MalformedJob"
    assert dead_letter["job_id"] is None


def test_worker_delivers_notification_and_records_idempotent_result(monkeypatch):
    sent = []

    class FakeSMTP:
        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return None

        def send_message(self, message):
            sent.append(message)

    monkeypatch.setenv("EMAIL_PROVIDER", "smtp")
    monkeypatch.setenv("SMTP_HOST", "mailpit")
    monkeypatch.setenv("SMTP_PORT", "1025")
    monkeypatch.setenv("EMAIL_FROM", "WorkSphere <no-reply@example.test>")
    monkeypatch.setattr(worker.smtplib, "SMTP", lambda *_args, **_kwargs: FakeSMTP())
    client = FakeRedis()
    job = {
        "job_id": "job-notification",
        "type": "notification",
        "notification": {
            "recipient": "member@example.test",
            "subject": "Task assigned",
            "text": "A task was assigned to you.",
        },
        "attempts": 0,
    }
    raw_job = json.dumps(job)
    client.lists[PROCESSING_KEY] = [raw_job]

    worker.process_job(client, raw_job)

    assert len(sent) == 1
    assert sent[0]["To"] == "member@example.test"
    assert sent[0]["Message-ID"] == "<job-notification@worksphere.local>"
    assert client.values["worksphere:jobs:status:job-notification"] == "completed"
    assert json.loads(
        client.values["worksphere:jobs:result:job-notification"]
    ) == {"delivered": True}
