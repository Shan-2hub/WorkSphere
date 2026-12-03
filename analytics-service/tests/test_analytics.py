from datetime import datetime, timezone
from io import StringIO

import csv

import pytest

from app.processing import analyze_csv, calculate_analytics
from app.report import write_report
from app.cli import main as cli_main


NOW = datetime(2026, 12, 2, tzinfo=timezone.utc)


def sample_tasks():
    return [
        {
            "task_id": "T1",
            "project_id": "P1",
            "assignee_id": "U1",
            "status": "completed",
            "created_at": "2026-11-28T00:00:00+00:00",
            "completed_at": "2026-11-30T00:00:00+00:00",
            "due_at": "2026-12-01T00:00:00+00:00",
            "estimate_hours": 4,
        },
        {
            "task_id": "T2",
            "project_id": "P1",
            "assignee_id": "U2",
            "status": "in_progress",
            "created_at": "2026-11-25T00:00:00+00:00",
            "due_at": "2026-11-29T00:00:00+00:00",
            "estimate_hours": 3,
        },
    ]


def test_calculates_project_delivery_metrics():
    result = calculate_analytics(sample_tasks(), now=NOW)
    summary = result["summary"]

    assert summary["total_tasks"] == 2
    assert summary["completed_tasks"] == 1
    assert summary["overdue_tasks"] == 1
    assert summary["completion_rate_percent"] == 50.0
    assert summary["average_cycle_time_days"] == 2.0
    assert summary["total_estimated_hours"] == 7.0
    assert summary["on_time_completed_tasks"] == 1


def test_calculates_assignee_workload():
    result = calculate_analytics(sample_tasks(), now=NOW)

    assert result["workload"] == [
        {"assignee_id": "U1", "task_count": 1},
        {"assignee_id": "U2", "task_count": 1},
    ]
    assert result["assignee_productivity"][0] == {
        "assignee_id": "U1",
        "task_count": 1,
        "completed_tasks": 1,
        "overdue_tasks": 0,
        "on_time_completed_tasks": 1,
        "estimated_hours": 4.0,
        "completed_estimated_hours": 4.0,
    }


def test_empty_export_returns_zero_metrics():
    result = calculate_analytics([], now=NOW)

    assert result["summary"]["total_tasks"] == 0
    assert result["summary"]["completion_rate_percent"] == 0
    assert result["workload"] == []


def test_rejects_missing_required_fields():
    with pytest.raises(ValueError, match="Missing required"):
        calculate_analytics([{"task_id": "T1"}], now=NOW)


def test_rejects_invalid_estimate():
    task = sample_tasks()[0]
    task["estimate_hours"] = -5

    with pytest.raises(ValueError, match="non-negative"):
        calculate_analytics([task], now=NOW)


@pytest.mark.parametrize("estimate", ["nan", "inf", "-inf"])
def test_rejects_non_finite_estimate(estimate):
    task = sample_tasks()[0]
    task["estimate_hours"] = estimate

    with pytest.raises(ValueError, match="finite non-negative"):
        calculate_analytics([task], now=NOW)


def test_rejects_completion_before_creation():
    task = sample_tasks()[0]
    task["completed_at"] = "2026-11-27T00:00:00+00:00"

    with pytest.raises(ValueError, match="precedes created_at"):
        calculate_analytics([task], now=NOW)


def test_consumes_input_iteratively():
    consumed = []

    def rows():
        for task in sample_tasks():
            consumed.append(task["task_id"])
            yield task

    result = calculate_analytics(rows(), now=NOW)

    assert result["summary"]["total_tasks"] == 2
    assert consumed == ["T1", "T2"]


def test_processes_csv():
    csv_data = StringIO(
        "task_id,project_id,status,created_at,assignee_id,"
        "due_at,completed_at,estimate_hours\n"
        "T1,P1,completed,2026-11-28T00:00:00+00:00,U1,"
        "2026-12-01T00:00:00+00:00,2026-11-30T00:00:00+00:00,4\n"
    )

    result = analyze_csv(csv_data, now=NOW)

    assert result["summary"]["total_tasks"] == 1
    assert result["summary"]["completed_tasks"] == 1


def test_writes_json_report():
    report = calculate_analytics(sample_tasks(), now=NOW)
    output = StringIO()

    write_report(report, output, "json")

    assert '"total_tasks": 2' in output.getvalue()
    assert '"assignee_productivity"' in output.getvalue()


def test_writes_csv_report_with_summary_and_breakdowns():
    report = calculate_analytics(sample_tasks(), now=NOW)
    output = StringIO()

    write_report(report, output, "csv")

    rows = list(csv.DictReader(StringIO(output.getvalue())))
    assert rows[0]["report_type"] == "summary"
    assert rows[0]["total_tasks"] == "2"
    assert any(row["report_type"] == "assignee" for row in rows)
    assert any(row["report_type"] == "status" for row in rows)
    assert any(row["report_type"] == "project" for row in rows)


def test_cli_streams_csv_report_to_stdout(tmp_path, monkeypatch, capsys):
    source = tmp_path / "tasks.csv"
    source.write_text(
        "task_id,project_id,status,created_at\n"
        "T1,P1,completed,2026-11-28T00:00:00Z\n",
        encoding="utf-8",
    )
    monkeypatch.setattr(
        "sys.argv",
        ["worksphere-analytics", str(source), "--format", "csv"],
    )

    cli_main()

    output = capsys.readouterr().out
    assert "report_type,identifier" in output
    assert "summary,all,1,1" in output
