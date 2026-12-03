import io
import logging
from uuid import uuid4

from fastapi import Depends, FastAPI, File, Header, HTTPException, Request, UploadFile
from fastapi.responses import JSONResponse

from app.processing import analyze_csv, calculate_analytics
from app.queue import (
    cancel_task_reminders,
    enqueue_analytics_job,
    enqueue_email_job,
    get_job_status,
    get_redis,
    get_redis_failure_diagnostics,
    list_dead_letter_jobs,
    retry_dead_letter_job,
)
from app.schemas import AnalyticsRequest, EmailJobRequest, ReminderJobRequest
from app.security import require_service_token

logger = logging.getLogger("worksphere-analytics")

app = FastAPI(
    title="WorkSphere Analytics Service",
    description="Project health, workload, cycle-time and delivery analytics.",
    version="1.0.0",
)


@app.middleware("http")
async def add_request_id(request: Request, call_next):
    request_id = str(uuid4())
    request.state.request_id = request_id
    response = await call_next(request)
    response.headers["X-Request-Id"] = request_id
    return response


@app.get("/health", tags=["Health"])
async def health():
    return {"status": "healthy", "service": "analytics-service"}


@app.get("/ready", tags=["Health"])
async def readiness():
    try:
        get_redis().ping()
        return {"status": "ready", "redis": "connected"}
    except Exception as exc:
        diagnostics = get_redis_failure_diagnostics(exc)
        logger.warning(
            "Analytics readiness check failed: Redis connection "
            "scheme=%s connection_scheme=%s tls=%s auth_configured=%s "
            "dns=%s error_types=%s "
            "connect_timeout_seconds=%s socket_timeout_seconds=%s",
            diagnostics["scheme"],
            diagnostics["connection_scheme"],
            diagnostics["tls"],
            diagnostics["auth_configured"],
            diagnostics["dns"],
            diagnostics["error_types"],
            diagnostics["connect_timeout_seconds"],
            diagnostics["socket_timeout_seconds"],
        )
        raise HTTPException(status_code=503, detail="Redis unavailable")


@app.post(
    "/api/v1/analytics/tasks",
    tags=["Analytics"],
    dependencies=[Depends(require_service_token)],
)
async def analyze_tasks(payload: AnalyticsRequest):
    try:
        result = calculate_analytics(
            task.model_dump(mode="json") for task in payload.tasks
        )
        return {"success": True, "data": result}
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@app.post(
    "/api/v1/analytics/tasks/csv",
    tags=["Analytics"],
    dependencies=[Depends(require_service_token)],
)
async def analyze_tasks_csv(file: UploadFile = File(...)):
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a CSV file")

    text_stream = io.TextIOWrapper(
        file.file,
        encoding="utf-8-sig",
        newline="",
    )

    try:
        result = analyze_csv(text_stream)
        return {"success": True, "data": result}
    except (ValueError, UnicodeDecodeError) as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    finally:
        await file.close()


@app.post(
    "/api/v1/jobs/analytics",
    tags=["Background Jobs"],
    dependencies=[Depends(require_service_token)],
)
async def submit_analytics_job(
    payload: AnalyticsRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
):
    if idempotency_key is not None and not 1 <= len(idempotency_key) <= 200:
        raise HTTPException(
            status_code=400,
            detail="Idempotency-Key must be between 1 and 200 characters",
        )

    try:
        job_id = enqueue_analytics_job(
            [task.model_dump(mode="json") for task in payload.tasks],
            idempotency_key=idempotency_key,
        )
        return {
            "success": True,
            "job_id": job_id,
            "status": "queued",
        }
    except Exception:
        logger.exception("Could not enqueue analytics job")
        raise HTTPException(status_code=503, detail="Could not enqueue job")


@app.post(
    "/api/v1/jobs/notifications",
    tags=["Background Jobs"],
    dependencies=[Depends(require_service_token)],
)
async def submit_notification_job(
    payload: EmailJobRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
):
    if idempotency_key is not None and not 1 <= len(idempotency_key) <= 200:
        raise HTTPException(
            status_code=400,
            detail="Idempotency-Key must be between 1 and 200 characters",
        )

    try:
        job_id = enqueue_email_job(
            "notification",
            payload.model_dump(mode="json"),
            idempotency_key or str(uuid4()),
        )
    except Exception:
        logger.exception("Could not enqueue notification job")
        raise HTTPException(status_code=503, detail="Could not enqueue job")

    return {"success": True, "job_id": job_id, "status": "queued"}


@app.post(
    "/api/v1/jobs/reminders",
    tags=["Background Jobs"],
    dependencies=[Depends(require_service_token)],
)
async def submit_reminder_job(
    payload: ReminderJobRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
):
    if idempotency_key is not None and not 1 <= len(idempotency_key) <= 200:
        raise HTTPException(
            status_code=400,
            detail="Idempotency-Key must be between 1 and 200 characters",
        )

    try:
        job_id = enqueue_email_job(
            "reminder",
            {
                "recipient": payload.recipient,
                "subject": payload.subject,
                "text": payload.text,
            },
            idempotency_key or str(uuid4()),
            run_at=payload.run_at,
            task_id=payload.task_id,
        )
    except Exception:
        logger.exception("Could not schedule reminder job")
        raise HTTPException(status_code=503, detail="Could not schedule reminder")

    return {"success": True, "job_id": job_id, "status": "scheduled"}


@app.delete(
    "/api/v1/jobs/reminders/{task_id}",
    tags=["Background Jobs"],
    dependencies=[Depends(require_service_token)],
)
async def cancel_reminder_jobs(task_id: str):
    try:
        cancelled = cancel_task_reminders(task_id)
    except Exception:
        logger.exception("Could not cancel reminders for task %s", task_id)
        raise HTTPException(status_code=503, detail="Could not cancel reminders")

    return {"success": True, "task_id": task_id, "cancelled": cancelled}


@app.get(
    "/api/v1/jobs/analytics/dead-letter",
    tags=["Background Jobs"],
    dependencies=[Depends(require_service_token)],
)
async def read_dead_letter_jobs():
    try:
        return {"success": True, "data": list_dead_letter_jobs()}
    except Exception:
        logger.exception("Could not read analytics dead-letter queue")
        raise HTTPException(status_code=503, detail="Redis unavailable")


@app.post(
    "/api/v1/jobs/analytics/dead-letter/{job_id}/retry",
    tags=["Background Jobs"],
    dependencies=[Depends(require_service_token)],
)
async def retry_dead_letter(job_id: str):
    try:
        retried = retry_dead_letter_job(job_id)
    except Exception:
        logger.exception("Could not retry dead-letter job %s", job_id)
        raise HTTPException(status_code=503, detail="Redis unavailable")

    if not retried:
        raise HTTPException(status_code=404, detail="Dead-letter job not found")

    return {"success": True, "job_id": job_id, "status": "queued"}


@app.get(
    "/api/v1/jobs/analytics/{job_id}",
    tags=["Background Jobs"],
    dependencies=[Depends(require_service_token)],
)
async def read_analytics_job(job_id: str):
    try:
        result = get_job_status(job_id)
    except Exception:
        logger.exception("Could not read analytics job %s", job_id)
        raise HTTPException(status_code=503, detail="Redis unavailable")

    if result is None:
        raise HTTPException(status_code=404, detail="Analytics job not found")

    return {"success": True, **result}


@app.get(
    "/api/v1/jobs/{job_id}",
    tags=["Background Jobs"],
    dependencies=[Depends(require_service_token)],
)
async def read_job(job_id: str):
    try:
        result = get_job_status(job_id)
    except Exception:
        logger.exception("Could not read job %s", job_id)
        raise HTTPException(status_code=503, detail="Redis unavailable")

    if result is None:
        raise HTTPException(status_code=404, detail="Job not found")

    return {"success": True, **result}


@app.exception_handler(Exception)
async def unexpected_error_handler(request, exc):
    request_id = getattr(request.state, "request_id", None)
    logger.exception(
        "Unhandled analytics request failure request_id=%s",
        request_id,
        exc_info=exc,
    )
    return JSONResponse(
        status_code=500,
        headers={"X-Request-Id": request_id} if request_id else None,
        content={
            "detail": "An unexpected analytics error occurred",
            "request_id": request_id,
        },
    )
