"""Every place a check is switched off says why (the checks plan, R7).

ruff (PGH003, PGH004) and basedpyright already refuse an ignore that does not name its
rule, and flag one that silences nothing. This adds the reason: after the rule, on the
same line (`# noqa: BLE001 - why`), or as a comment on the line above. A file-level
exception (`# pyright: reportX=false`) is followed by a comment saying why.
"""

import re
from pathlib import Path

from src.config import ROOT

CHECKED = [
    ROOT / "src",
    ROOT / "packages",
    ROOT / "tests",
    ROOT / "evals",
    ROOT / "serve.py",
    ROOT / "graph.py",
]

# An ignore on a line of code, and whatever follows its rule list.
_IGNORE = re.compile(
    r"#\s*(?:noqa:\s*[A-Z0-9]+(?:\s*,\s*[A-Z0-9]+)*|(?:type|pyright):\s*ignore\[[^\]]*\])(.*)$"
)
_REASON = re.compile(r"^\s*-{1,2}\s*\S")
_FILE_PRAGMA = re.compile(r"^#\s*pyright:\s*(?!ignore|basic|standard|strict)\w+\s*=")


def _files() -> list[Path]:
    found: list[Path] = []
    for path in CHECKED:
        found += sorted(path.rglob("*.py")) if path.is_dir() else [path]
    # This file plants bare ignores in its own example text.
    return [p for p in found if ".venv" not in p.parts and p != Path(__file__)]


def hatches_without_reason(files: list[Path], root: Path = ROOT) -> list[str]:
    """Each ignore or file-level exception that does not say why, as path:line."""
    missing: list[str] = []
    for path in files:
        lines = path.read_text(encoding="utf-8").splitlines()
        for n, line in enumerate(lines):
            where = f"{path.relative_to(root)}:{n + 1}"
            if _FILE_PRAGMA.match(line):
                after = lines[n + 1].strip() if n + 1 < len(lines) else ""
                if not after.startswith("#"):
                    missing.append(where)
                continue
            found = _IGNORE.search(line)
            if found is None:
                continue
            above = lines[n - 1].strip() if n > 0 else ""
            if not _REASON.match(found.group(1)) and not above.startswith("#"):
                missing.append(where)
    return missing


def test_every_ignore_says_why() -> None:
    missing = hatches_without_reason(_files())
    assert not missing, (
        "say why after the rule (`# noqa: BLE001 - why`) or in a comment on the line above: "
        + ", ".join(missing)
    )


def test_a_bare_ignore_is_caught(tmp_path: Path) -> None:
    planted = tmp_path / "planted.py"
    planted.write_text(
        "x = 1  # noqa: F841\n"
        "y = 2  # noqa: F841 - kept for the example\n"
        "# pyright: reportAny=false\n"
        "z = 3\n"
    )
    missing = hatches_without_reason([planted], root=tmp_path)
    assert missing == ["planted.py:1", "planted.py:3"]
