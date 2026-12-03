import csv
import math
from collections import Counter
from datetime import datetime, timezone
from typing import Iterable, TextIO


def parse_datetime(value: str | None) -> datetime | None:
    if not value:
        return None

    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except (AttributeError, TypeError, ValueError):
        return None

    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)

    return parsed


def normalize_task(row: dict) -> dict:
    required = ("task_id", "project_id", "status", "created_at")
    values = {key: str(row.get(key) or "").strip() for key in required}
    missing = [key for key, value in values.items() if not value]

    if missing:
        raise ValueError("Missing required task fields: " + ", ".join(missing))

    created_at = parse_datetime(values["created_at"])
    if created_at is None:
        raise ValueError(f"Invalid created_at for task {values['task_id']}")

    completed_value = str(row.get("completed_at") or "").strip()
    due_value = str(row.get("due_at") or "").strip()
    completed_at = parse_datetime(completed_value)
    due_at = parse_datetime(due_value)

    if completed_value and completed_at is None:
        raise ValueError(f"Invalid completed_at for task {values['task_id']}")

    if due_value and due_at is None:
        raise ValueError(f"Invalid due_at for task {values['task_id']}")

    if completed_at and completed_at < created_at:
        raise ValueError(
            f"completed_at precedes created_at for task {values['task_id']}"
        )

    try:
        estimate_hours = float(row.get("estimate_hours") or 0)
    except (TypeError, ValueError):
        raise ValueError(f"Invalid estimate_hours for task {values['task_id']}")

    if not math.isfinite(estimate_hours) or estimate_hours < 0:
        raise ValueError(
            f"estimate_hours must be a finite non-negative number for task "
            f"{values['task_id']}"
        )

    status = values["status"].lower()
    if not status:
        raise ValueError(f"Invalid status for task {values['task_id']}")

    return {
        "task_id": values["task_id"],
        "project_id": values["project_id"],
        "assignee_id": str(row.get("assignee_id") or "").strip() or "unassigned",
        "status": status,
        "created_at": created_at,
        "due_at": due_at,
        "completed_at": completed_at,
        "estimate_hours": estimate_hours,
    }


def calculate_analytics(
    rows: Iterable[dict],
    now: datetime | None = None,
) -> dict:
    now = now or datetime.now(timezone.utc)
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)

    total = 0
    completed = 0
    overdue = 0
    on_time_completed = 0
    total_cycle_days = 0.0
    cycle_count = 0
    estimated_hours = 0.0
    workload = Counter()
    status_counts = Counter()
    project_counts = Counter()
    assignee_productivity: dict[str, dict[str, int | float]] = {}

    for raw_row in rows:
        task = normalize_task(raw_row)
        task_completed = task["status"] in {"completed", "done", "closed"}
        task_overdue = bool(
            not task_completed and task["due_at"] and task["due_at"] < now
        )
        assignee = task["assignee_id"]
        assignee_metrics = assignee_productivity.setdefault(
            assignee,
            {
                "task_count": 0,
                "completed_tasks": 0,
                "overdue_tasks": 0,
                "on_time_completed_tasks": 0,
                "estimated_hours": 0.0,
                "completed_estimated_hours": 0.0,
            },
        )

        total += 1
        status = task["status"]
        status_counts[status] += 1
        project_counts[task["project_id"]] += 1
        workload[assignee] += 1
        estimated_hours += task["estimate_hours"]
        assignee_metrics["task_count"] += 1
        assignee_metrics["estimated_hours"] += task["estimate_hours"]

        if task_completed:
            completed += 1
            assignee_metrics["completed_tasks"] += 1
            assignee_metrics["completed_estimated_hours"] += task["estimate_hours"]

            if (
                task["due_at"]
                and task["completed_at"]
                and task["completed_at"] <= task["due_at"]
            ):
                on_time_completed += 1
                assignee_metrics["on_time_completed_tasks"] += 1

            if task["completed_at"]:
                cycle_days = (
                    task["completed_at"] - task["created_at"]
                ).total_seconds() / 86400
                total_cycle_days += cycle_days
                cycle_count += 1
        elif task_overdue:
            overdue += 1
            assignee_metrics["overdue_tasks"] += 1

    completion_rate = (completed / total * 100) if total else 0.0

    return {
        "summary": {
            "total_tasks": total,
            "completed_tasks": completed,
            "overdue_tasks": overdue,
            "on_time_completed_tasks": on_time_completed,
            "completion_rate_percent": round(completion_rate, 2),
            "average_cycle_time_days": round(
                total_cycle_days / cycle_count, 2
            ) if cycle_count else 0.0,
            "total_estimated_hours": round(estimated_hours, 2),
        },
        "workload": [
            {"assignee_id": assignee, "task_count": count}
            for assignee, count in sorted(workload.items())
        ],
        "assignee_productivity": [
            {
                "assignee_id": assignee,
                **{
                    key: round(value, 2) if isinstance(value, float) else value
                    for key, value in metrics.items()
                },
            }
            for assignee, metrics in sorted(assignee_productivity.items())
        ],
        "status_breakdown": dict(sorted(status_counts.items())),
        "project_breakdown": dict(sorted(project_counts.items())),
    }


def analyze_csv(file: TextIO, now: datetime | None = None) -> dict:
    reader = csv.DictReader(file)

    required_columns = {"task_id", "project_id", "status", "created_at"}
    if not reader.fieldnames or not required_columns.issubset(reader.fieldnames):
        raise ValueError(
            "CSV must include columns: task_id, project_id, status, created_at"
        )

    return calculate_analytics(reader, now=now)
