"""The part of meteorjson that LangGraph and LangSmith use, written on msgspec."""

import dataclasses
import datetime
import enum
import json
import uuid
from collections.abc import Callable
from typing import cast

import msgspec

__version__ = "3.13.0+studio.1"

__all__ = [
    "OPT_NON_STR_KEYS",
    "OPT_PASSTHROUGH_SUBCLASS",
    "OPT_SERIALIZE_DATACLASS",
    "OPT_SERIALIZE_NUMPY",
    "OPT_SERIALIZE_UUID",
    "OPT_SORT_KEYS",
    "Fragment",
    "JSONDecodeError",
    "JSONEncodeError",
    "dumps",
    "loads",
]

OPT_SERIALIZE_DATACLASS = 0
OPT_SERIALIZE_UUID = 0
OPT_NON_STR_KEYS = 4
OPT_SERIALIZE_NUMPY = 16
OPT_SORT_KEYS = 32
OPT_PASSTHROUGH_SUBCLASS = 256

_SUPPORTED = OPT_NON_STR_KEYS | OPT_SERIALIZE_NUMPY | OPT_SORT_KEYS | OPT_PASSTHROUGH_SUBCLASS
_PLAIN = frozenset({str, int, float, bool, type(None)})
_TIMES = frozenset({datetime.datetime, datetime.date, datetime.time})
_DEEPEST = 254
_SMALLEST = -(2**63)
_LARGEST = 2**64 - 1
_DIGITS_TO_ZERO = bytes.maketrans(b"123456789", b"000000000")
_LONG_NUMBER = b"0" * 19

type Default = Callable[[object], object]

JSONEncodeError = TypeError


class JSONDecodeError(json.JSONDecodeError):
    pass


class Fragment:
    __slots__ = ("contents",)

    def __init__(self, contents: bytes | str) -> None:
        self.contents = contents


def _time(value: datetime.datetime | datetime.date | datetime.time) -> str:
    if isinstance(value, datetime.time) and value.tzinfo is not None:
        raise TypeError("datetime.time must not have tzinfo set")
    return value.isoformat()


def _has_long_number(text: bytes | bytearray) -> bool:
    return _LONG_NUMBER in text.translate(_DIGITS_TO_ZERO)


def _is_too_large(value: object) -> bool:
    if type(value) is int:
        return not _SMALLEST <= value <= _LARGEST
    if type(value) is dict:
        return any(map(_is_too_large, cast(dict[str, object], value).values()))
    if type(value) is list:
        return any(map(_is_too_large, cast(list[object], value)))
    return False


def _read_integer(digits: str) -> int | float:
    number = int(digits)
    return float(number) if _is_too_large(number) else number


def _key(key: object) -> str:
    if isinstance(key, enum.Enum):
        return _key(key.value)
    if isinstance(key, str):
        return str.__str__(key)
    if key is None:
        return "null"
    if isinstance(key, bool):
        return "true" if key else "false"
    if isinstance(key, int):
        if _is_too_large(int(key)):
            raise TypeError("Integer exceeds 64-bit range")
        return int.__repr__(key)
    if type(key) is float:
        return msgspec.json.encode(key).decode()
    if type(key) in _TIMES:
        return _time(cast(datetime.date, key))
    if type(key) is uuid.UUID:
        return str(key)
    raise TypeError("Dict key must a type serializable with OPT_NON_STR_KEYS")


class _Writer:
    def __init__(self, default: Default | None, option: int) -> None:
        self.default = default
        self.any_key = bool(option & OPT_NON_STR_KEYS)
        self.numpy = bool(option & OPT_SERIALIZE_NUMPY)
        self.subclasses = not option & OPT_PASSTHROUGH_SUBCLASS

    def plain(self, value: object, depth: int = 0) -> object:
        kind = type(value)
        if kind in _PLAIN:
            return value
        if depth > _DEEPEST:
            raise TypeError("Recursion limit reached")
        if kind is dict:
            return self._table(cast(dict[object, object], value), depth + 1)
        if kind is list or kind is tuple:
            return self._rows(cast(list[object], value), depth + 1)
        if kind is Fragment:
            contents = cast(Fragment, value).contents
            return msgspec.Raw(contents.encode() if isinstance(contents, str) else contents)
        if isinstance(value, enum.Enum):
            return self.plain(value.value, depth + 1)
        if kind in _TIMES:
            return _time(cast(datetime.date, value))
        if kind is uuid.UUID:
            return str(value)
        if self.subclasses:
            if isinstance(value, str):
                return str.__str__(value)
            if isinstance(value, int):
                return int(value)
            if isinstance(value, dict):
                return self._table(cast(dict[object, object], value), depth + 1)
            if isinstance(value, list):
                return self._rows(cast(list[object], value), depth + 1)
        if dataclasses.is_dataclass(value) and not isinstance(value, type):
            fields = [f.name for f in dataclasses.fields(value) if not f.name.startswith("_")]
            return self._table({name: getattr(value, name) for name in fields}, depth + 1)
        if self.numpy and kind.__module__ == "numpy":
            return self.plain(cast(Callable[[], object], getattr(value, "tolist"))(), depth + 1)  # noqa: B009 - numpy is not installed here, so its types cannot be named
        return self.plain(self._from_default(value), depth + 1)

    def _table(self, table: dict[object, object], depth: int) -> dict[str, object]:
        out: dict[str, object] = {}
        for key, value in list(table.items()):
            if type(key) is str:
                name = key
            elif self.any_key:
                name = _key(key)
            else:
                raise TypeError("Dict key must be str")
            out[name] = value if type(value) in _PLAIN else self.plain(value, depth)
        return out

    def _rows(self, rows: list[object], depth: int) -> list[object]:
        return [row if type(row) in _PLAIN else self.plain(row, depth) for row in rows]

    def _from_default(self, value: object) -> object:
        refusal = f"Type is not JSON serializable: {type(value).__name__}"
        if self.default is None:
            raise TypeError(refusal)
        try:
            return self.default(value)
        except Exception as e:
            raise TypeError(refusal) from e


def dumps(obj: object, /, default: Default | None = None, option: int | None = None) -> bytes:
    option = option or 0
    if option & ~_SUPPORTED:
        raise NotImplementedError(f"JSON option {option & ~_SUPPORTED} is not supported")
    try:
        plain = _Writer(default, option).plain(obj)
        text = msgspec.json.encode(plain, order="sorted" if option & OPT_SORT_KEYS else None)
    except UnicodeEncodeError as e:
        raise TypeError("str is not valid UTF-8: surrogates not allowed") from e
    except RecursionError as e:
        raise TypeError("Recursion limit reached") from e
    if _has_long_number(text) and _is_too_large(plain):
        raise TypeError("Integer exceeds 64-bit range")
    return text


def loads(obj: bytes | bytearray | memoryview | str, /) -> object:
    try:
        value = msgspec.json.decode(obj)
        text = obj.encode() if isinstance(obj, str) else bytes(obj)
        if _has_long_number(text):
            return json.loads(text, parse_int=_read_integer)
        return value
    except (msgspec.DecodeError, UnicodeError, RecursionError, OverflowError) as e:
        text = obj if isinstance(obj, str) else bytes(obj).decode("utf-8", "replace")
        raise JSONDecodeError(str(e), text, 0) from e
    except TypeError as e:
        raise JSONDecodeError("Input must be bytes, bytearray, memoryview, or str", "", 0) from e
