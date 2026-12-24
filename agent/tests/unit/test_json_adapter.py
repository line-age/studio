"""Our `meteorjson` (packages/meteorjson) writes and reads what the real one does."""

import json
import re
import sys
import threading
from collections.abc import Callable
from pathlib import Path

import meteorjson
import pytest
from langgraph.checkpoint.serde.jsonplus import JsonPlusSerializer

from tests.unit import json_cases

RECORDED = json.loads(
    (Path(__file__).parent / "data" / "meteorjson-3.13.0.json").read_text(encoding="utf-8")
)
OURS = json_cases.outputs(meteorjson)


def _same_number_sign(text: str) -> str:
    return re.sub(r"(?<=\d)e\+(?=\d)", "e", text)


def test_the_module_is_ours() -> None:
    assert meteorjson.__version__ == "3.13.0+studio.1"


@pytest.mark.parametrize("kind", ["write", "without default", "default gives none", "generated"])
def test_writes_what_the_real_one_writes(kind: str) -> None:
    ours = {name: _same_number_sign(text) for name, text in OURS[kind].items()}
    real = {name: _same_number_sign(text) for name, text in RECORDED[kind].items()}
    assert ours == real


def test_reads_what_the_real_one_reads() -> None:
    assert OURS["read"] == RECORDED["read"]


def test_a_secret_is_masked_where_subclasses_go_to_default() -> None:
    masked = meteorjson.dumps(
        {"key": json_cases.Secret("hidden")},
        default=json_cases.default_for(meteorjson),
        option=meteorjson.OPT_PASSTHROUGH_SUBCLASS,
    )
    assert masked == b'{"key":"***"}'


def test_a_request_with_a_large_integer_is_stored_in_langgraphs_own_format() -> None:
    value = meteorjson.loads(b'{"n": 1180591620717411303424}')
    kind, stored = JsonPlusSerializer(pickle_fallback=True).dumps_typed(value)
    assert kind == "msgpack"
    assert JsonPlusSerializer().loads_typed((kind, stored)) == {"n": 2.0**70}


def test_an_option_it_does_not_have_is_refused_by_name() -> None:
    with pytest.raises(NotImplementedError, match="JSON option 1 is not supported"):
        meteorjson.dumps({}, option=1)


def test_a_lone_surrogate_is_refused_in_the_words_langgraph_looks_for() -> None:
    with pytest.raises(TypeError, match="surrogates not allowed"):
        meteorjson.dumps("a\ud800")


def test_what_default_raised_is_kept_as_the_cause() -> None:
    with pytest.raises(TypeError, match="not JSON serializable: Broken") as refused:
        meteorjson.dumps(json_cases.Broken(), default=json_cases.default_for(meteorjson))
    assert isinstance(refused.value.__cause__, ValueError)


def test_without_default_an_unknown_type_is_refused() -> None:
    with pytest.raises(TypeError, match="not JSON serializable: Nothing"):
        meteorjson.dumps(json_cases.Nothing())


def test_a_value_that_holds_itself_is_refused() -> None:
    loop: list[object] = []
    loop.append(loop)
    with pytest.raises(TypeError, match="Recursion limit"):
        meteorjson.dumps(loop)


def test_a_write_near_pythons_own_limit_is_a_type_error() -> None:
    value: object = 1
    for _ in range(200):
        value = [value]

    def deeper(write: Callable[[], bytes]) -> bytes:
        try:
            return deeper(write)
        except RecursionError:
            return write()

    with pytest.raises(TypeError, match="Recursion limit"):
        deeper(lambda: meteorjson.dumps(value))


@pytest.mark.parametrize("opening, closing", [(b"[", b"]"), (b'{"a":', b"}")])
def test_very_deep_text_is_refused_and_does_not_crash(opening: bytes, closing: bytes) -> None:
    with pytest.raises(meteorjson.JSONDecodeError):
        meteorjson.loads(opening * 100_000 + b"1" + closing * 100_000)


@pytest.mark.parametrize("text", ['{"a": 1}', b'{"a": 1}', bytearray(b'{"a": 1}')])
def test_reads_text_and_bytes(text: str | bytes | bytearray) -> None:
    assert meteorjson.loads(text) == {"a": 1}
    if not isinstance(text, str):
        assert meteorjson.loads(memoryview(text)) == {"a": 1}


@pytest.mark.parametrize("text", ["{", "\ud800", None])
def test_a_text_it_cannot_read_is_a_value_error(text: str) -> None:
    with pytest.raises(ValueError) as refused:
        meteorjson.loads(text)
    assert isinstance(refused.value, json.JSONDecodeError)


def test_a_numpy_value_is_written_as_its_list() -> None:
    array = type("ndarray", (), {"__module__": "numpy", "tolist": lambda self: [1, 2.5]})()
    assert meteorjson.dumps(array, option=meteorjson.OPT_SERIALIZE_NUMPY) == b"[1,2.5]"
    with pytest.raises(TypeError):
        meteorjson.dumps(array)


def test_a_table_another_thread_changes_is_still_written() -> None:
    before = sys.getswitchinterval()
    table: dict[str, object] = {str(n): {"n": n} for n in range(2000)}
    stop = threading.Event()

    def change() -> None:
        n = 0
        while not stop.is_set():
            table[f"new {n % 500}"] = 1
            table.pop(f"new {(n + 250) % 500}", None)
            n += 1

    other = threading.Thread(target=change)
    sys.setswitchinterval(1e-5)
    other.start()
    try:
        for _ in range(100):
            assert meteorjson.dumps(table).startswith(b'{"0":')
    finally:
        stop.set()
        other.join()
        sys.setswitchinterval(before)
