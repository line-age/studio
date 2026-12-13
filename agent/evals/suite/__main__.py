"""Run the Agent's eval cases through DeepEval: `uv run python -m evals.suite`.

    uv run python -m evals.suite                      every case, from its recording: free
    uv run python -m evals.suite --scenario 8         the cases under scenario 8
    uv run python -m evals.suite --behaviour B44      the cases of one behaviour
    uv run python -m evals.suite --case B01-001       one case
    uv run python -m evals.suite --repeat 3           each case three times, by majority
    uv run python -m evals.suite --live --yes         call the model and record it: paid
    uv run python -m evals.suite --live --stale --yes only the cases with no recording
    ... -- <options>                                  passed on to `deepeval test run`

Use this, never `deepeval test run` or `pytest` directly. DeepEval reads `.env` files
when it is imported, sends usage data unless told not to, and wraps up a run after pytest
has returned. So this sets its switches before importing it, and holds one guard around
every process of the run (evals/suite/guard.py): a connection to anything but this
machine's own sockets is refused, named, and fails the run. A live run may reach the
model's host and nothing else.

The exit code is our gate's, read from the records the tests wrote (evals/gates.py):
DeepEval's pass or fail per test does not decide it. A paid mode is a flag here, never a
variable in the shell, and `--live` runs nothing without `--yes`.
"""

import argparse
import datetime as dt
import json
import os
import sys
import tempfile
from pathlib import Path

from evals import replay
from evals.suite import guard

HERE = Path(__file__).parent
RUNS = HERE.parent / "runs"
# Set by this launcher and read by the suite's conftest, which refuses to run without it.
LAUNCHED = "STUDIO_EVALS_LAUNCHED"
# The one host a live run may reach.
MODEL_HOST = "api.anthropic.com"
# Options a live run refuses: workers each hold their own cap, and a repeat of pytest's
# own asks every case again, past the count that was agreed to.
ONE_PROCESS = ("-n", "--numprocesses", "--num-processes", "--dist", "--tx", "--repeat", "--count")
# pytest's codes for a run that went wrong itself, apart from tests that failed.
BROKEN = (2, 3, 4)


def _deepeval(targets: list[str], passed_on: list[str]) -> tuple[int, list[str]]:
    """Run `deepeval test run` on the targets, guarded. Its code, and the hosts refused."""
    os.environ["DEEPEVAL_DISABLE_DOTENV"] = "1"
    os.environ["DEEPEVAL_TELEMETRY_OPT_OUT"] = "1"
    os.environ["AGENT_TRACING"] = "false"
    os.environ[LAUNCHED] = str(os.getpid())
    with tempfile.TemporaryDirectory() as folder:
        os.environ[guard.REFUSED] = str(Path(folder) / "refused")
        guard.install()
        # main is where the commands are attached to the app; cli.app alone has none.
        from deepeval.cli.main import app  # pyright: ignore[reportPrivateImportUsage]

        try:
            app(
                ["test", "run", *targets, "-p", "evals.suite.guard", *passed_on],
                standalone_mode=False,
            )
            code = 0
        except SystemExit as stop:
            code = stop.code if isinstance(stop.code, int) else 1
        return code, guard.refused()


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m evals.suite", description="The Agent's evals.")
    parser.add_argument("tests", nargs="*", help="test files to run in place of the cases")
    parser.add_argument("--scenario", type=int, action="append", help="only this scenario")
    parser.add_argument("--behaviour", action="append", help="B01; only this behaviour")
    parser.add_argument("--case", action="append", help="B01-001; only this case")
    parser.add_argument("--repeat", type=int, default=1, help="ask each case this many times")
    parser.add_argument("--live", action="store_true", help="call the model and record it")
    parser.add_argument("--yes", action="store_true", help="with --live: go ahead and spend")
    parser.add_argument("--stale", action="store_true", help="with --live: only stale cases")
    parser.add_argument(
        "--recorded", type=Path, help="the recordings folder, when not evals/recorded"
    )
    parser.add_argument("--runs", type=Path, default=RUNS, help="where the run is saved")
    return parser


def _name(args: argparse.Namespace) -> str:
    parts = [
        *(f"s{n}" for n in args.scenario or []),
        *(args.behaviour or []),
        *(args.case or []),
    ]
    return ("-".join(parts) or "full") + ("-stale" if args.live and args.stale else "")


def _preflight(args: argparse.Namespace, cases: list) -> str | None:
    """Say what a live run would ask. Why it may not run, or None when it may."""
    asked = sum(1 + len(c.turns) for c in cases) * args.repeat
    known = [replay.calls_recorded(c.id) for c in cases]
    guess = sum(k if k is not None else 1 + len(c.turns) for k, c in zip(known, cases, strict=True))
    model = os.environ.get("AGENT_MODEL", "anthropic:claude-sonnet-5-5")
    print(
        f"Live: {len(cases)} cases, {asked} questions, about {guess * args.repeat} model "
        f"calls (stops at {replay.CAP}), on {model}."
    )
    if asked > replay.QUESTIONS:
        return f"More than {replay.QUESTIONS} questions in one live run: narrow it."
    if not args.yes:
        return "Nothing was run. Add --yes to spend this."
    return None


def main(argv: list[str] | None = None) -> int:
    given = list(sys.argv[1:] if argv is None else argv)
    split = given.index("--") if "--" in given else len(given)
    args, passed_on = _parser().parse_args(given[:split]), given[split + 1 :]
    for name in (
        guard.ALLOWED,
        *(f"STUDIO_EVALS_{n}" for n in ("CASES", "REPEAT", "LIVE", "RECORDED")),
    ):
        os.environ.pop(name, None)  # never taken from the shell
    if args.tests:
        code, refused = _deepeval(args.tests, passed_on)
        if refused:
            print(f"Not offline: this run tried to reach {', '.join(refused)}.")
        return 1 if refused else code

    from evals.suite import records, select

    if args.repeat < 1:
        print("--repeat is 1 or more.")
        return 2
    if (args.yes or args.stale) and not args.live:
        print("--yes and --stale go with --live.")
        return 2
    if args.recorded:
        os.environ[select.RECORDED] = str(args.recorded.resolve())
        replay.RECORDED = args.recorded.resolve()
    try:
        cases = select.narrow(args.scenario, args.behaviour, args.case, stale=args.stale)
    except LookupError as exc:
        print(f"{exc}.")
        return 2
    if not cases:
        print("No case fits: nothing was run.")
        return 0 if args.stale else 2
    if args.live:
        from dotenv import load_dotenv

        load_dotenv(HERE.parents[1] / ".env")
        stop = _preflight(args, cases)
        if stop:
            print(stop)
            return 0 if stop.startswith("Nothing was run") else 2
        if any(option.startswith(ONE_PROCESS) for option in passed_on):
            print("A live run is one process: its cap of model calls is counted in one place.")
            return 2
        os.environ.pop("PYTEST_ADDOPTS", None)  # options from the shell could add workers
        os.environ[guard.ALLOWED] = MODEL_HOST
        os.environ[select.LIVE] = "1"
    os.environ[select.CASES] = ",".join(c.id for c in cases)
    os.environ[select.REPEAT] = str(args.repeat)

    from evals.baseline import load_baseline
    from evals.gates import read
    from evals.report import text

    with tempfile.TemporaryDirectory() as folder:
        os.environ[records.FOLDER] = folder
        code, refused = _deepeval([str(HERE / "test_agent.py")], passed_on)
        if refused:
            print(f"Not offline: this run tried to reach {', '.join(refused)}.")
            return 1
        if code in BROKEN:
            print(f"The run broke (pytest ended with {code}): nothing was judged.")
            return code
        mode = "live" if args.live else "replay"
        result = records.read(Path(folder), cases, args.repeat, _name(args), mode)
    report = read(result, load_baseline())
    print(text(report))
    args.runs.mkdir(parents=True, exist_ok=True)
    saved = args.runs / f"{dt.datetime.now().strftime('%Y%m%d-%H%M%S')}-{_name(args)}.json"
    saved.write_text(json.dumps(result, indent=1, ensure_ascii=False))
    print(f"Run saved: {saved}")
    return 1 if report["gates"] else 0


if __name__ == "__main__":
    sys.exit(main())
