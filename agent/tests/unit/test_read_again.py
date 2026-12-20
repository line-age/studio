"""A thing read twice in one question: the model is given the same result again, from
what was read, so it has it in front of it and store is not asked again (the model asked
up to twelve times when told only that it had read it)."""

import pytest

from evals.world import FakeStore, load_world
from src.tools.handles import Handles
from src.tools.question import QuestionContext
from tests.support import _Bound


@pytest.fixture(scope="module")
def world():
    return load_world("small")


def tools(world):
    from src.tools import TOOLS

    store = FakeStore(world)
    context = QuestionContext(store.client(), Handles(), "gas")
    return store, {t.name: _Bound(t, context) for t in TOOLS}


def test_a_feature_read_again_gives_the_same_result_and_asks_store_nothing(world):
    store, t = tools(world)
    s01 = world["codes"]["s01"]
    first, _ = t["read_feature"].func(s01)
    asked = len(store.requests)

    again, artifact = t["read_feature"].func(s01)

    assert again == first
    assert artifact == {}
    assert len(store.requests) == asked


def test_a_context_read_again_gives_the_same_result_and_asks_store_nothing(world):
    store, t = tools(world)
    s01 = world["codes"]["s01"]
    first, _ = t["read_context"].func(s01)
    asked = len(store.requests)

    again, artifact = t["read_context"].func(s01)

    assert again == first
    assert artifact == {}
    assert len(store.requests) == asked
