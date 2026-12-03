import csv
import json
from typing import Literal, TextIO


CSV_COLUMNS = (
    "report_type",
    "identifier",
    "total_tasks",
    "completed_tasks",
    "overdue_tasks",
    "on_time_completed_tasks",
    "completion_rate_percent",
    "average_cycle_time_days",
    "estimated_hours",
    "completed_estimated_hours",
    "task_count",
)


def _csv_rows(report: dict):
    summary = report["summary"]
    yield {
        "report_type": "summary",
        "identifier": "all",
        "total_tasks": summary["total_tasks"],
        "completed_tasks": summary["completed_tasks"],
        "overdue_tasks": summary["overdue_tasks"],
        "on_time_completed_tasks": summary["on_time_completed_tasks"],
        "completion_rate_percent": summary["completion_rate_percent"],
        "average_cycle_time_days": summary["average_cycle_time_days"],
        "estimated_hours": summary["total_estimated_hours"],
    }

    for item in report["assignee_productivity"]:
        yield {
            "report_type": "assignee",
            "identifier": item["assignee_id"],
            "completed_tasks": item["completed_tasks"],
            "overdue_tasks": item["overdue_tasks"],
            "on_time_completed_tasks": item["on_time_completed_tasks"],
            "estimated_hours": item["estimated_hours"],
            "completed_estimated_hours": item["completed_estimated_hours"],
            "task_count": item["task_count"],
        }

    for status, count in report["status_breakdown"].items():
        yield {"report_type": "status", "identifier": status, "task_count": count}

    for project, count in report["project_breakdown"].items():
        yield {"report_type": "project", "identifier": project, "task_count": count}


def write_report(
    report: dict,
    output: TextIO,
    report_format: Literal["json", "csv"],
) -> None:
    if report_format == "json":
        json.dump(report, output, ensure_ascii=False, indent=2)
        output.write("\n")
        return

    if report_format != "csv":
        raise ValueError(f"Unsupported report format: {report_format}")

    writer = csv.DictWriter(output, fieldnames=CSV_COLUMNS, extrasaction="ignore")
    writer.writeheader()
    writer.writerows(_csv_rows(report))
