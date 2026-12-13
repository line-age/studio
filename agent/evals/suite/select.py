"""Which cases a run asks: the command narrows, and every process of the run reads the
same answer from the environment the launcher set."""

import os

from evals.ask import _key
from evals.cases import Case, load

# Set by the launcher, never by hand: a paid mode is a flag on the command.
CASES = "STUDIO_EVALS_CASES"
REPEAT = "STUDIO_EVALS_REPEAT"
LIVE = "STUDIO_EVALS_LIVE"
RECORDED = "STUDIO_EVALS_RECORDED"


def narrow(
    scenarios: list[int] | None = None,
    behaviours: list[str] | None = None,
    ids: list[str] | None = None,
    stale: bool = False,
) -> list[Case]:
    """The cases under every narrowing given; all of them when none is."""
    from evals import replay

    cases = load()
    known = {c.id for c in cases}
    for wanted in ids or []:
        if wanted not in known:
            raise LookupError(f"no case {wanted}")
    if scenarios:
        cases = [c for c in cases if c.scenario in scenarios]
    if behaviours:
        cases = [c for c in cases if c.behaviour in behaviours]
    if ids:
        cases = [c for c in cases if c.id in ids]
    if stale:
        cases = [c for c in cases if replay.load(c.id, _key(c)) is None]
    return cases


def from_env() -> list[Case]:
    from pathlib import Path

    from evals import replay

    if os.environ.get(RECORDED):
        replay.RECORDED = Path(os.environ[RECORDED])
    wanted = os.environ.get(CASES)
    if wanted is None:
        return load()
    ids = set(wanted.split(","))
    return [c for c in load() if c.id in ids]
