import argparse
import csv
import json
import tempfile
import time
import tracemalloc
from pathlib import Path

from app.processing import analyze_csv


def run_benchmark(row_count: int) -> dict[str, int | float]:
    with tempfile.TemporaryDirectory(prefix="worksphere-benchmark-") as directory:
        input_path = Path(directory) / "tasks.csv"
        with input_path.open("w", encoding="utf-8", newline="") as output:
            writer = csv.writer(output)
            writer.writerow(
                (
                    "task_id",
                    "project_id",
                    "status",
                    "created_at",
                    "assignee_id",
                    "due_at",
                    "completed_at",
                    "estimate_hours",
                )
            )
            for index in range(row_count):
                completed = index % 4 == 0
                writer.writerow(
                    (
                        f"T{index}",
                        f"P{index % 20}",
                        "completed" if completed else "in_progress",
                        "2026-01-01T00:00:00Z",
                        f"U{index % 50}",
                        "2026-01-15T00:00:00Z",
                        "2026-01-10T00:00:00Z" if completed else "",
                        2,
                    )
                )

        tracemalloc.start()
        started = time.perf_counter()
        with input_path.open("r", encoding="utf-8", newline="") as source:
            report = analyze_csv(source)
        elapsed = time.perf_counter() - started
        _, peak_bytes = tracemalloc.get_traced_memory()
        tracemalloc.stop()

    return {
        "rows": row_count,
        "total_tasks": report["summary"]["total_tasks"],
        "elapsed_seconds": round(elapsed, 4),
        "rows_per_second": round(row_count / elapsed, 2) if elapsed else 0,
        "peak_memory_mib": round(peak_bytes / (1024 * 1024), 2),
    }


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Benchmark streaming task CSV analytics."
    )
    parser.add_argument("--rows", type=int, default=100_000)
    args = parser.parse_args()
    if args.rows < 1:
        parser.error("--rows must be greater than zero")
    print(json.dumps(run_benchmark(args.rows), indent=2))


if __name__ == "__main__":
    main()
