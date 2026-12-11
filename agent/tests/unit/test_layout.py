"""The Layout table in agent/AGENTS.md names every module (the checks plan, R8).

The table is where an agent or a person finds what a module is for. A module it does
not name is found only by reading the tree, so a new one is added to the table with it.
The search engine (src/cite) is described by its own README instead.
"""

import re
from pathlib import Path

from src.config import ROOT


def unnamed(layout: str, src: Path) -> list[str]:
    """The modules under `src` the layout text does not name, as paths from the root."""
    missing: list[str] = []
    for path in sorted(src.rglob("*.py")):
        parts = path.relative_to(src).parts
        if path.name == "__init__.py" or parts[0] == "cite":
            continue
        if not re.search(rf"\b{re.escape(path.stem)}\b", layout):
            missing.append(str(path.relative_to(src.parent)))
    return missing


def _layout() -> str:
    guide = (ROOT / "AGENTS.md").read_text(encoding="utf-8")
    return guide.split("## Layout", 1)[1].split("\n## ", 1)[0]


def test_the_layout_table_names_every_module() -> None:
    missing = unnamed(_layout(), ROOT / "src")
    assert not missing, f"add these to the Layout table in agent/AGENTS.md: {missing}"


def test_a_module_left_out_is_caught(tmp_path: Path) -> None:
    src = tmp_path / "src"
    (src / "agent").mkdir(parents=True)
    (src / "agent" / "graph.py").write_text("")
    (src / "agent" / "planted.py").write_text("")
    assert unnamed("| `src/agent/graph.py` | the graph |", src) == ["src/agent/planted.py"]
