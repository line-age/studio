"""What the chat may set on Studio's screen: `contract/screen-commands.json`, one file
both sides read (KTD2 of plan 2026-12-14-002). Each filter is one of Studio's own, by
its key, with what its value is, the comparisons it can say and the networks it
applies to (`networks` null: every network). The frontend keeps a copy that a test
holds equal; change both together."""

import json
from typing import Annotated

from pydantic import AfterValidator, WithJsonSchema

from src.config import ROOT
from src.json_types import Json

CATALOGUE: Json = json.loads((ROOT / "contract" / "screen-commands.json").read_text())
FILTERS: dict[str, Json] = {f["key"]: f for f in CATALOGUE["filters"]}


def a_filter(key: str) -> str:
    """The key of one of Studio's filters; a ValueError for a name the catalogue lacks."""
    if key not in FILTERS:
        raise ValueError(f"{key!r} is not a filter Studio has")
    return key


# A filter's key in a schema: checked against the catalogue, and written in the answer's
# JSON schema as the list of keys, so Studio's copy of the contract can check it too.
FilterKey = Annotated[
    str, AfterValidator(a_filter), WithJsonSchema({"enum": list(FILTERS), "type": "string"})
]
