import json
import logging
import os
import smtplib
import ssl
import time
from email.message import EmailMessage

from app.processing import calculate_analytics
from app.queue import (
    DEAD_LETTER_KEY,
    JOB_TTL_SECONDS,
    MAX_ATTEMPTS,
    PROCESSING_KEY,
    QUEUE_KEY,
    get_redis,
    promote_due_jobs,
)


logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)

logger = logging.getLogger("worksphere-worker")

_FAIL_JOB_SCRIPT = """
local attempts = redis.call('INCR', KEYS[5])
redis.call('EXPIRE', KEYS[5], ARGV[3])
local job = cjson.decode(ARGV[1])
job['attempts'] = attempts
job['last_error'] = ARGV[2]
local encoded = cjson.encode(job)
redis.call('LREM', KEYS[1], 1, ARGV[1])

if attempts >= tonumber(ARGV[4]) then
    redis.call('RPUSH', KEYS[3], encoded)
    redis.call('SET', KEYS[4], 'failed', 'EX', ARGV[3])
    return attempts
end

redis.call('LPUSH', KEYS[2], encoded)
redis.call('SET', KEYS[4], 'queued', 'EX', ARGV[3])
return attempts
"""

_MALFORMED_JOB_SCRIPT = """
redis.call('LREM', KEYS[1], 1, ARGV[1])
redis.call('RPUSH', KEYS[2], ARGV[2])
"""


def recover_unfinished_jobs(client):
    recovered = 0

    while True:
        job = client.rpoplpush(PROCESSING_KEY, QUEUE_KEY)
        if job is None:
            break
        recovered += 1

    if recovered:
        logger.warning("Recovered %s unfinished jobs after worker restart", recovered)

    return recovered


def _dead_letter_malformed_job(client, raw_job: str, reason: str) -> None:
    record = json.dumps(
        {
            "job_id": None,
            "attempts": MAX_ATTEMPTS,
            "last_error": reason,
        },
        separators=(",", ":"),
    )
    client.eval(_MALFORMED_JOB_SCRIPT, 2, PROCESSING_KEY, DEAD_LETTER_KEY, raw_job, record)


def send_notification_email(job_id: str, notification: dict) -> dict:
    provider = os.getenv("EMAIL_PROVIDER", "disabled")
    if provider == "disabled":
        raise RuntimeError("Email provider is disabled")
    if provider != "smtp":
        raise ValueError("Unsupported email provider")

    host = os.getenv("SMTP_HOST")
    sender = os.getenv("EMAIL_FROM")
    port = int(os.getenv("SMTP_PORT", "1025"))
    if not host or not sender or not 1 <= port <= 65535:
        raise ValueError("SMTP configuration is incomplete")

    recipient = notification.get("recipient")
    subject = notification.get("subject")
    text = notification.get("text")
    if not all(isinstance(value, str) and value for value in (recipient, subject, text)):
        raise ValueError("Notification content is invalid")

    username = os.getenv("SMTP_USER")
    password = os.getenv("SMTP_PASSWORD")
    if bool(username) != bool(password):
        raise ValueError("SMTP credentials must be configured together")

    message = EmailMessage()
    message["From"] = sender
    message["To"] = recipient
    message["Subject"] = subject
    message["Message-ID"] = f"<{job_id}@worksphere.local>"
    message["X-WorkSphere-Job-ID"] = job_id
    message.set_content(text)

    timeout = 10
    if os.getenv("SMTP_SECURE") == "true":
        with smtplib.SMTP_SSL(
            host,
            port,
            timeout=timeout,
            context=ssl.create_default_context(),
        ) as server:
            if username and password:
                server.login(username, password)
            server.send_message(message)
    else:
        with smtplib.SMTP(host, port, timeout=timeout) as server:
            if os.getenv("SMTP_STARTTLS") == "true":
                server.starttls(context=ssl.create_default_context())
            if username and password:
                server.login(username, password)
            server.send_message(message)

    return {"delivered": True}


def process_job(client, raw_job: str):
    try:
        job = json.loads(raw_job)
    except json.JSONDecodeError:
        _dead_letter_malformed_job(client, raw_job, "MalformedJob")
        logger.error("Malformed job moved to dead-letter queue")
        return

    if not isinstance(job, dict) or not isinstance(job.get("job_id"), str):
        _dead_letter_malformed_job(client, raw_job, "InvalidJobEnvelope")
        logger.error("Invalid job envelope moved to dead-letter queue")
        return

    job_id = job["job_id"]
    done_key = f"worksphere:jobs:done:{job_id}"
    result_key = f"worksphere:jobs:result:{job_id}"
    status_key = f"worksphere:jobs:status:{job_id}"
    attempts_key = f"worksphere:jobs:attempts:{job_id}"

    if client.get(status_key) == "cancelled":
        client.lrem(PROCESSING_KEY, 1, raw_job)
        return

    if client.exists(done_key):
        client.lrem(PROCESSING_KEY, 1, raw_job)
        return

    try:
        if job.get("type") != "analytics":
            if job.get("type") not in {"notification", "reminder"}:
                raise ValueError("Unsupported job type")
            result = send_notification_email(job_id, job.get("notification", {}))
        else:
            result = calculate_analytics(job.get("tasks", []))
        pipeline = client.pipeline(transaction=True)
        pipeline.set(result_key, json.dumps(result), ex=JOB_TTL_SECONDS)
        pipeline.set(done_key, "1", ex=JOB_TTL_SECONDS)
        pipeline.set(status_key, "completed", ex=JOB_TTL_SECONDS)
        pipeline.lrem(PROCESSING_KEY, 1, raw_job)
        pipeline.delete(attempts_key)
        pipeline.execute()

        logger.info("Completed analytics job %s", job_id)

    except Exception as exc:
        reason = type(exc).__name__
        attempts = client.eval(
            _FAIL_JOB_SCRIPT,
            5,
            PROCESSING_KEY,
            QUEUE_KEY,
            DEAD_LETTER_KEY,
            status_key,
            attempts_key,
            raw_job,
            reason,
            JOB_TTL_SECONDS,
            MAX_ATTEMPTS,
        )

        if attempts >= MAX_ATTEMPTS:
            logger.error(
                "Analytics job %s moved to dead-letter queue after %s attempts (%s)",
                job_id,
                attempts,
                reason,
            )
        else:
            logger.warning(
                "Analytics job %s failed; retry %s/%s queued (%s)",
                job_id,
                attempts,
                MAX_ATTEMPTS,
                reason,
            )


def run_worker():
    client = get_redis()
    client.ping()

    recover_unfinished_jobs(client)
    logger.info("WorkSphere analytics worker started")

    while True:
        try:
            promote_due_jobs(client)
        except Exception:
            logger.exception("Could not promote scheduled jobs")

        raw_job = client.brpoplpush(
            QUEUE_KEY,
            PROCESSING_KEY,
            timeout=1,
        )

        if raw_job is None:
            continue

        process_job(client, raw_job)


if __name__ == "__main__":
    while True:
        try:
            run_worker()
        except Exception:
            logger.exception("Worker connection failed; retrying in 5 seconds")
            time.sleep(5)
