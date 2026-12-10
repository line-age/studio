"""Count the flags log: where the Agent struggled, most often first. Calls no model.

    uv run python -m src.agent.flags_report            # the last 7 days
    uv run python -m src.agent.flags_report --days 30 --log path/to/flags.jsonl

A person reads it and decides what to change. `blocked/other` means a check wrote a
sentence `flags.BLOCKED_CODES` does not know yet: give it a code.
"""

import argparse
import json
from collections import Counter
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

from src.config import load

SITES_SHOWN = 5


def read(path: Path, since: datetime) -> list[dict[str, Any]]:
    """The log's flags from `since` on; a line that is not a flag is skipped."""
    out: list[dict[str, Any]] = []
    if not path.exists():
        return out
    for line in path.read_text(encoding="utf-8").splitlines():
        try:
            entry = json.loads(line)
            at = datetime.fromisoformat(entry["at"])
        except (ValueError, KeyError, TypeError):
            continue
        if at >= since:
            out.append(entry)
    return out


def report(entries: list[dict[str, Any]], since: datetime, until: datetime) -> str:
    questions = {(e.get("thread"), e.get("question")) for e in entries}
    lines = [
        f"Flags, {since:%Y-%m-%d} to {until:%Y-%m-%d}: {len(entries)} in {len(questions)} turns",
    ]
    if not entries:
        return lines[0] + "\nNothing was flagged."
    counts = Counter(f"{e['kind']}/{e['code']}" for e in entries)
    width = max(len(name) for name in counts)
    for name, n in counts.most_common():
        line = f"  {name:<{width}}  {n:>4}"
        if name.startswith("cite_attempt/"):
            sites = Counter(
                e.get("site") or "?" for e in entries if f"{e['kind']}/{e['code']}" == name
            )
            line += "   " + ", ".join(f"{s} {k}" for s, k in sites.most_common(SITES_SHOWN))
        lines.append(line)
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=(__doc__ or "").splitlines()[0])
    parser.add_argument("--days", type=int, default=7)
    parser.add_argument("--log", type=Path, default=None, help="default: AGENT_FLAGS_LOG")
    args = parser.parse_args(argv)
    path = args.log or load().flags_log
    if path is None:
        raise SystemExit("AGENT_FLAGS_LOG is off: no flags are kept.")
    until = datetime.now(UTC)
    since = until - timedelta(days=args.days)
    print(report(read(path, since), since, until))


if __name__ == "__main__":
    main()
