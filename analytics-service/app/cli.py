import argparse
import sys
from datetime import datetime
from pathlib import Path

from app.processing import analyze_csv, parse_datetime
from app.report import write_report


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Stream a WorkSphere task export and write an analytics report."
    )
    parser.add_argument("input", type=Path, help="Input task activity CSV")
    parser.add_argument(
        "--format", choices=("json", "csv"), default="json", dest="report_format"
    )
    parser.add_argument(
        "--output",
        type=Path,
        help="Output report path (defaults to stdout)",
    )
    parser.add_argument(
        "--now",
        help="Reference time in ISO-8601 format (defaults to current UTC time)",
    )
    return parser


def main() -> None:
    parser = build_parser()
    args = parser.parse_args()
    reference_time: datetime | None = None

    if args.now:
        reference_time = parse_datetime(args.now)
        if reference_time is None:
            parser.error("--now must be a valid ISO-8601 datetime")

    try:
        with args.input.open("r", encoding="utf-8-sig", newline="") as source:
            report = analyze_csv(source, now=reference_time)

        if args.output:
            with args.output.open("w", encoding="utf-8", newline="") as destination:
                write_report(report, destination, args.report_format)
        else:
            write_report(report, sys.stdout, args.report_format)
    except (OSError, UnicodeDecodeError, ValueError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
