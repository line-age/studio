"""Invented values and texts, to compare our `meteorjson` with the real library's output."""

import dataclasses
import datetime
import enum
import random
import uuid
from collections import namedtuple
from collections.abc import Callable
from types import ModuleType

SERVER = ("OPT_SERIALIZE_NUMPY", "OPT_NON_STR_KEYS")
TRACER = (
    "OPT_SERIALIZE_NUMPY",
    "OPT_SERIALIZE_DATACLASS",
    "OPT_SERIALIZE_UUID",
    "OPT_NON_STR_KEYS",
    "OPT_PASSTHROUGH_SUBCLASS",
)
TRACER_FAST = tuple(name for name in TRACER if name != "OPT_NON_STR_KEYS")
OPTION_SETS: tuple[tuple[str, ...], ...] = ((), SERVER, TRACER, TRACER_FAST, ("OPT_SORT_KEYS",))


class Colour(enum.Enum):
    RED = "red"
    THREE = 3


class Word(enum.StrEnum):
    YES = "yes"


class Level(enum.IntEnum):
    HIGH = 9


class Secret(str):
    pass


class Count(int):
    pass


class Ratio(float):
    pass


class Table(dict[object, object]):
    pass


class Rows(list[object]):
    pass


class Moment(datetime.datetime):
    pass


@dataclasses.dataclass
class Pipe:
    name: object
    size: object
    _hidden: int = 0


@dataclasses.dataclass(slots=True)
class Slim:
    name: object


Pair = namedtuple("Pair", "left right")


class Ready:
    def __init__(self, text: bytes | str) -> None:
        self.text = text


class Nothing:
    pass


class Refused:
    pass


class Broken:
    pass


class Endless:
    pass


def default_for(library: ModuleType) -> Callable[[object], object]:
    def default(value: object) -> object:
        if isinstance(value, Ready):
            return library.Fragment(value.text)
        if isinstance(value, Secret):
            return "***"
        if isinstance(value, Pair):
            return value._asdict()
        if isinstance(value, set):
            return sorted(value, key=repr)
        if isinstance(value, dict):
            return dict(value)
        if isinstance(value, list | tuple):
            return list(value)
        if isinstance(value, datetime.datetime):
            return "a moment"
        if isinstance(value, int):
            return int(value)
        if isinstance(value, float):
            return float(value)
        if isinstance(value, Nothing):
            return None
        if isinstance(value, Endless):
            return value
        if isinstance(value, Broken):
            return int("broken")
        raise TypeError("refused")

    return default


def _nested(depth: int) -> object:
    value: object = 1
    for _ in range(depth):
        value = [value]
    return value


_WEST = datetime.timezone(datetime.timedelta(hours=-5, minutes=-30))

NAMED: dict[str, object] = {
    "none": None,
    "true": True,
    "numbers": [0, -1, 2**53 + 1, 2**63 - 1, -(2**63), 2**64 - 1],
    "integers just inside": {"a": [-(2**63), 2**64 - 1]},
    "integer too large": {"a": [2**64]},
    "integer too small": {"a": {"b": -(2**63) - 1}},
    "integer subclass too large": Count(2**70),
    "long digits in text": "123456789012345678901234567890",
    "floats": [0.1, -0.0, 1.0, 1e15, 1e16, 1e22, 1e-5, 1e-7, 5e-324, 1.7976931348623157e308],
    "not a number": [float("nan"), float("inf"), float("-inf")],
    "text": 'é漢😀 "quoted" \\ / < \u2028 \x00 \x1f \x7f \t \n \r \b \f',
    "lone surrogate": "a\ud800b",
    "lone surrogate key": {"\udc00": 1},
    "datetime": datetime.datetime(2026, 1, 2, 3, 4, 5),
    "datetime parts": [
        datetime.datetime(2026, 1, 2, 3, 4, 5, 60),
        datetime.datetime(2026, 1, 2, tzinfo=datetime.UTC),
        datetime.datetime(2026, 1, 2, tzinfo=_WEST),
        datetime.datetime(1, 1, 1),
    ],
    "date": datetime.date(2026, 1, 2),
    "time": [datetime.time(1, 2, 3), datetime.time(1, 2, 3, 4)],
    "time with a zone": datetime.time(1, 2, 3, tzinfo=datetime.UTC),
    "datetime subclass": Moment(2026, 1, 2),
    "uuid": uuid.UUID(int=5),
    "enums": [Colour.RED, Colour.THREE, Word.YES, Level.HIGH],
    "dataclass": Pipe("Alder", [1, Pipe("Birch", None)]),
    "dataclass with slots": Slim("Alder"),
    "dataclass type": Pipe,
    "named tuple": Pair(1, "b"),
    "tuple": (1, (2, 3)),
    "set": {1, 2, 3},
    "secret": {"key": Secret("hidden"), "list": [Secret("hidden")]},
    "secret as a key": {Secret("hidden"): 1},
    "subclasses": [Count(4), Ratio(1.5), Table({"a": 1}), Rows([1, 2])],
    "default gives none": Nothing(),
    "default refuses": Refused(),
    "default breaks": Broken(),
    "default never ends": Endless(),
    "bytes": b"abc",
    "ready-made": {"a": [Ready(b'{"n": 1.50}'), Ready('"\u00e9"')]},
    "unsorted": {"b": 1, "a": {"d": 1, "c": 2}, "é": 3, "Z": 4},
    "empty": [{}, [], (), ""],
    "depth 200": _nested(200),
    "depth 300": _nested(300),
    "key none": {None: 1},
    "key bool": {True: 1, False: 2},
    "key int": {5: 1, -6: 2},
    "key int too large": {2**64: 1},
    "key int subclass": {Count(7): 1},
    "key float": {1.5: 1, 2.0: 2, float("inf"): 3},
    "key date": {datetime.date(2026, 1, 2): 1},
    "key datetime": {datetime.datetime(2026, 1, 2, tzinfo=datetime.UTC): 1},
    "key time": {datetime.time(1, 2): 1},
    "key uuid": {uuid.UUID(int=5): 1},
    "key enum": {Colour.RED: 1, Colour.THREE: 2, Level.HIGH: 3},
    "key tuple": {(1, 2): 1},
    "key bytes": {b"a": 1},
}

TEXTS: dict[str, bytes] = {
    "object": b'{"a": [1, 2.5, true, false, null, "x"]}',
    "repeated key": b'{"a": 1, "a": 2}',
    "spaces": b" \n\t1\r ",
    "floats": b"[1.0, -0.0, 1e5, 1E-7, 0.1, 123456789.123456789]",
    "integers": b"[0, -0, 9223372036854775807, -9223372036854775808, 18446744073709551615]",
    "integers over 64 bits": b'{"a": [18446744073709551616, -9223372036854775809], "b": 1}',
    "integer of 300 digits": b"1" * 300,
    "integer larger than any float": b"1" * 400,
    "integer of 5000 digits": b"1" * 5000,
    "long digits in text": b'["123456789012345678901234567890", 1, 1.5, null]',
    "escapes": rb'"\u00e9\ud83d\ude00\n\"\\\/"',
    "empty text": b"",
    "nan": b"NaN",
    "infinity": b"[Infinity]",
    "too large": b"1e400",
    "comma at the end": b"[1,]",
    "comma in an object": b'{"a": 1,}',
    "leading zero": b"01",
    "plus": b"+1",
    "bare point": b"1.",
    "single quotes": b"{'a': 1}",
    "comment": b"[1] // x",
    "two values": b"1 2",
    "cut short": b'{"a": [1',
    "lone surrogate": rb'"\ud800"',
    "raw line break": b'"a\nb"',
    "invalid utf-8": b'"\xff"',
    "byte order mark": b"\xef\xbb\xbf1",
    "number as a key": b"{1: 2}",
}


def generated(count: int) -> list[tuple[tuple[str, ...], object]]:
    chance = random.Random(7)

    def text() -> str:
        return "".join(
            chance.choice('abc é漢😀"\\\n\x00<\u2028') for _ in range(chance.randrange(8))
        )

    def leaf() -> object:
        kinds: list[Callable[[], object]] = [
            lambda: None,
            lambda: chance.random() < 0.5,
            lambda: chance.randrange(-(2**63), 2**64),
            lambda: chance.randrange(100),
            chance.random,
            lambda: chance.uniform(-1, 1) * 10.0 ** chance.randrange(-300, 300),
            text,
            lambda: Secret(text()),
            lambda: Count(4),
            lambda: Colour.RED,
            lambda: datetime.datetime(2026, 1, chance.randrange(1, 28), 1, 2, 3, 45),
            lambda: uuid.UUID(int=chance.getrandbits(128)),
            lambda: Ready(b'{"n": 1.50}'),
            lambda: Refused() if chance.random() < 0.2 else Nothing(),
        ]
        return chance.choice(kinds)()

    def key() -> object:
        if chance.random() < 0.9:
            return text()
        odd: list[object] = [Secret("k"), None, True, 5, 1.5, Colour.RED, uuid.UUID(int=1)]
        return chance.choice(odd)

    def value(depth: int = 0) -> object:
        roll = chance.random()
        if depth > 4 or roll < 0.3:
            return leaf()
        size = chance.randrange(4)
        if roll < 0.6:
            table = {key(): value(depth + 1) for _ in range(size)}
            return Table(table) if chance.random() < 0.3 else table
        if roll < 0.9:
            rows = [value(depth + 1) for _ in range(size)]
            return chance.choice([rows, tuple(rows), Rows(rows)])
        return chance.choice([Pair, Pipe])(value(depth + 1), value(depth + 1))

    return [(chance.choice(OPTION_SETS), value()) for _ in range(count)]


def _gives_none(value: object) -> None:
    return None


def written(
    library: ModuleType,
    value: object,
    options: tuple[str, ...],
    default: Callable[[object], object] | None,
) -> str:
    option = 0
    for name in options:
        option |= getattr(library, name)
    try:
        return library.dumps(value, default=default, option=option).decode()
    except TypeError:
        return "refused"


def read(library: ModuleType, text: bytes) -> str:
    try:
        return repr(library.loads(text))
    except library.JSONDecodeError:
        return "refused"


def outputs(library: ModuleType) -> dict[str, dict[str, str]]:
    default = default_for(library)
    return {
        "write": {
            f"{name} / {'+'.join(options) or 'no options'}": written(
                library, value, options, default
            )
            for name, value in NAMED.items()
            for options in OPTION_SETS
        },
        "without default": {
            name: written(library, value, SERVER, None) for name, value in NAMED.items()
        },
        "default gives none": {
            name: written(library, value, SERVER, _gives_none) for name, value in NAMED.items()
        },
        "generated": {
            f"{n} / {'+'.join(options) or 'no options'}": written(library, value, options, default)
            for n, (options, value) in enumerate(generated(400))
        },
        "read": {name: read(library, text) for name, text in TEXTS.items()},
    }
