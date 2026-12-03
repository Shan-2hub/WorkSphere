# Assessment 05 - Streaming task-export processing

`app.processing` is a reusable, standard-library-only Python module for validating
task-export rows and calculating delivery/productivity metrics. CSV records are
consumed one at a time; the process retains aggregate counters keyed by project,
status, and assignee rather than retaining the input dataset.

## Input

The CSV requires `task_id`, `project_id`, `status`, and `created_at`. Optional
columns are `assignee_id`, `due_at`, `completed_at`, and `estimate_hours`.
Dates must be ISO-8601 values (a missing timezone is interpreted as UTC).
Invalid dates, negative/non-finite estimates, and completion times earlier than
creation produce an explicit validation error.

## Run and export

From `analytics-service`:

```powershell
python -m app.cli sample-tasks.csv --format json --output report.json
python -m app.cli sample-tasks.csv --format csv --output report.csv
python -m app.cli sample-tasks.csv --format json --now 2026-12-02T00:00:00Z
```

JSON includes a summary, workload, per-assignee productivity, and status/project
breakdowns. CSV writes the same information as typed rows (`summary`,
`assignee`, `status`, `project`) for spreadsheet/reporting tools. Omitting
`--output` writes to standard output. The input file is opened as a stream and
the CLI does not load it all into memory.

## Example metrics

For `sample-tasks.csv` at `2026-12-02T00:00:00Z`, the summary contains:

```json
{
  "total_tasks": 2,
  "completed_tasks": 1,
  "overdue_tasks": 1,
  "on_time_completed_tasks": 1,
  "completion_rate_percent": 50.0,
  "average_cycle_time_days": 2.0,
  "total_estimated_hours": 8.0
}
```

## Tests and benchmark

Run correctness and invalid-input coverage with:

```powershell
python -m pytest -q
```

The benchmark generates a CSV on disk, then measures elapsed time and Python
peak allocations while processing it without retaining generated rows:

```powershell
python -m app.benchmark --rows 100000
```

Results depend on hardware and Python version; record the emitted row count,
throughput, and peak memory when submitting performance evidence. Memory use is
proportional to the number of distinct aggregation keys, not total task rows.

Two local runs on Windows with Python 3.11 each processed 100,000 rows. They
took 2.63–6.20 seconds (16,130–38,012 rows/second) with 0.08 MiB measured
Python peak allocations. Treat these as reproducible sample measurements, not
a hardware-independent performance guarantee; timing varied between runs.
