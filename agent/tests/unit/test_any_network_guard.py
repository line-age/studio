import re
from pathlib import Path

from src.config import ROOT

STUDIO = ROOT.parent / "frontend"

ALLOWED = {
    "the rules file": ["frontend/src/data/attribute-rules.json"],
    "a network's own words": [
        "frontend/src/data/network-words.ts",
        "agent/src/answer/help_words.py",
    ],
    "cite's facts": [
        "agent/src/cite",
        "agent/src/flows/cite_flow.py",
        "agent/src/flows/cite_input.py",
        "agent/src/flows/cite_networks.py",
        "agent/src/answer/finding_facts.py",
        "agent/src/clients/store_writer.py",
        "frontend/src/data/agent/finding-facts.ts",
        "frontend/src/screens/studio/panels/agent-finding.tsx",
    ],
    "an invented sample": [
        "frontend/src/test",
    ],
}
_PLACES = [p for paths in ALLOWED.values() for p in paths]
_TESTS = re.compile(r"(\.test\.|\.stories\.|/test_[^/]*\.py$|/__snapshots__/|/conftest\.py$)")
_SOURCE = {".py", ".ts", ".tsx", ".json", ".md", ".css"}
_GUIDES = {"AGENTS.md", "CLAUDE.md"}


def _workspace_path(path: Path) -> str:
    return path.relative_to(ROOT.parent).as_posix()


def _allowed(name: str) -> bool:
    return any(name == place or name.startswith(f"{place}/") for place in _PLACES)


def written_for_one_size(roots: list[Path]) -> list[str]:
    found = []
    for root in roots:
        for path in sorted(root.rglob("*")):
            name = _workspace_path(path)
            if path.suffix not in _SOURCE or _TESTS.search(name) or _allowed(name):
                continue
            if "__pycache__" in path.parts or path.name in _GUIDES:
                continue
            text = path.read_text(encoding="utf-8")
            found += [
                f"{name}:{n}"
                for n, line in enumerate(text.splitlines(), 1)
                if re.search(r"diameter", line, re.IGNORECASE)
            ]
    return found


def test_nothing_outside_its_places_is_written_for_one_networks_size():
    assert written_for_one_size([ROOT / "src", STUDIO / "src"]) == []


def test_every_allowed_place_exists():
    assert [p for p in _PLACES if not (ROOT.parent / p).exists()] == []
