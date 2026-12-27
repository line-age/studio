"""What the graph needs of a search service, whichever one it is given.

Each test runs on every service in `SERVICES`: the scripted fake the evals use, and the
real one. A service passes when a search can be started, followed line by line, read
once it is done and found again by its id, and when a second search is refused while
one runs.
"""

import tempfile
import time
from pathlib import Path

import pytest

from evals.world import FakeCite
from src.cite.local import LocalCite
from src.clients.cite_service import IDLE_SECONDS, MAX_SECONDS, CiteBusy
from src.clients.cite_service import Run as _Run
from tests.cite.corpus_support import HITS, Corpus, answer, corpus_context
from tests.cite.support import ScriptedModel, scripted

SECTION = {
    "pipe_id": "P-1",
    "section_id": "S-1",
    "name": "",
    "places": ["Sampleton", "Exampleville"],
    "places_given": ["Sampleton", "Exampleville"],
    "states": [],
    "attributes": ["Ownership"],
    "observations": [{"year": 1931}],
    "search_window": {"from": 1930, "to": 1931},
}


def _fake():
    return FakeCite("owner_found", polls=2)


class _Slow(ScriptedModel):
    """The engine's model, scripted, taking a moment per call as a real one does."""

    def _generate(self, *args, **kwargs):
        time.sleep(0.2)
        return super()._generate(*args, **kwargs)


def _local():
    model = _Slow(messages=iter(scripted("Done.").messages))
    cache = Path(tempfile.mkdtemp())
    return LocalCite(lambda: corpus_context(model, Corpus(answer(*HITS, total=12)), cache))


SERVICES = {"fake": _fake, "local": _local}


@pytest.fixture(params=sorted(SERVICES))
def service(request):
    return SERVICES[request.param]()


def follow(run, seconds: float = 20.0) -> list[str]:
    """Follow a search to its end as `follow_cite_search` does: touch, take the lines."""
    lines, deadline = [], time.monotonic() + seconds
    while not run.done():
        assert time.monotonic() < deadline, "the search did not end"
        run.touch()
        lines += run.take_lines()
        time.sleep(0.01)
    return lines + run.take_lines()


def test_a_started_search_has_an_id_and_is_found_again_by_it(service):
    run = service.start(SECTION)
    assert isinstance(run.id, str) and run.id
    assert service.get(run.id) is run
    follow(run)


def test_an_id_the_service_never_gave_finds_nothing(service):
    assert service.get("no-such-search") is None


def test_lines_arrive_in_order_and_each_is_given_once(service):
    run = service.start(SECTION)
    lines = follow(run)
    assert lines[0] == "Our corpus of the journals: searched, 2 pages listed"
    assert not any("web" in line for line in lines)
    assert all(isinstance(line, str) and line for line in lines)
    assert run.take_lines() == []


def test_what_our_journals_matched_is_known_once_they_answered(service):
    run = service.start(SECTION)
    follow(run)
    assert run.matched() == {"passages": 12, "listed": 2}


def test_a_search_that_is_done_has_a_result_for_the_section_asked(service):
    run = service.start(SECTION)
    follow(run)
    assert run.done()
    result = run.result()
    assert result["section"]["section_id"] == "S-1"
    assert result["status"] in ("ok", "invalid", "failed")
    assert run.error() is None


def test_a_cancelled_search_ends_with_no_result_and_says_stopped(service):
    run = service.start(SECTION)
    run.cancel()
    deadline = time.monotonic() + 20
    while not run.done():
        assert time.monotonic() < deadline, "the search did not stop"
        time.sleep(0.01)
    assert run.result() is None
    assert run.error() == "stopped"


# The idle rule and the cap are the run's own, whoever follows the search -----------------


def test_a_run_nobody_touches_for_fifteen_seconds_is_idle():
    assert IDLE_SECONDS == 15.0
    run = _Run(release=lambda: None)
    assert not run.idle(IDLE_SECONDS)
    run._touched -= IDLE_SECONDS + 1
    assert run.idle(IDLE_SECONDS)
    run.touch()
    assert not run.idle(IDLE_SECONDS)


def test_a_run_older_than_twenty_minutes_is_idle_however_often_it_is_touched():
    assert MAX_SECONDS == 20 * 60
    run = _Run(release=lambda: None)
    run._started -= MAX_SECONDS + 1
    run.touch()
    assert run.idle(IDLE_SECONDS)


def test_a_run_finishes_once_and_frees_the_service_once():
    freed = []
    run = _Run(release=lambda: freed.append(1))
    run.finish({"status": "ok"}, None)
    run.finish(None, "late")
    assert run.done() and run.result() == {"status": "ok"} and run.error() is None
    assert freed == [1]


def test_a_second_search_is_refused_while_the_fake_is_busy():
    service = _fake()
    service.busy = True
    with pytest.raises(CiteBusy):
        service.start(SECTION)
