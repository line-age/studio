"""What cite writes, the Agent can read: every list of values in both agree.

cite (src/cite/schemas.py) writes a run's result; the Agent reads it through its own
models (src/flows/cite_result.py), which never import cite, so each list of values is
written twice. A value cite adds that the Agent does not list would pass every test on a
sample result and fail only on the live run that first produces it. This walks both
schemas and fails on such a value instead.
"""

from typing import Any, Literal

from pydantic import BaseModel

from src.cite.schemas import RESULT_SCHEMA_VERSION, RunResult
from src.flows.cite_result import CiteResult


def _values(schema: dict[str, Any], defs: dict[str, Any], path: str = "") -> dict[str, set]:
    """Every list of allowed values in `schema`, by where it sits."""
    found: dict[str, set] = {}
    if "$ref" in schema:
        return _values(defs[schema["$ref"].split("/")[-1]], defs, path)
    if "enum" in schema:
        found[path] = set(schema["enum"])
    if "const" in schema:
        found[path] = {schema["const"]}
    for name, sub in schema.get("properties", {}).items():
        found |= _values(sub, defs, f"{path}.{name}")
    if "items" in schema:
        found |= _values(schema["items"], defs, f"{path}[]")
    for sub in schema.get("anyOf", []):
        found |= _values(sub, defs, path)
    return found


def _lists(model: type[BaseModel], mode: Literal["validation", "serialization"]) -> dict[str, set]:
    schema = model.model_json_schema(mode=mode)
    return _values(schema, schema.get("$defs", {}))


WRITTEN = _lists(RunResult, "serialization")
READ = _lists(CiteResult, "validation")


def test_the_walk_finds_the_shared_lists() -> None:
    assert len(WRITTEN.keys() & READ.keys()) >= 10


def test_every_value_cite_writes_the_agent_reads() -> None:
    missing = {
        path: sorted(WRITTEN[path] - READ[path])
        for path in WRITTEN.keys() & READ.keys()
        if WRITTEN[path] - READ[path]
    }
    assert not missing, f"cite writes values the Agent does not read: {missing}"


def test_the_agent_reads_the_version_cite_writes() -> None:
    assert READ[".schema_version"] == {RESULT_SCHEMA_VERSION}
