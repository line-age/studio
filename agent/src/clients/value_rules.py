"""What a claim's value may be: Studio's one rules file, the same rules Studio's Edit window
reads.

`contract/attribute-rules.json` is store's attribute registry (value type, enum words,
feature kinds, networks) plus limits store does not enforce yet: a quantity's units and its
lower bound. The frontend keeps a copy that a test holds equal; change both together. Every
bundle the Agent sends is checked here first (`store_writer.ProposalClient.propose`), so a
claim that breaks the rules is caught before it leaves, in the words store uses.
"""

import json
import re
from collections.abc import Iterable

from src.config import ROOT
from src.json_types import Json

CONTRACT = json.loads((ROOT / "contract" / "attribute-rules.json").read_text())
RULES: dict[str, Json] = {a["key"]: a for a in CONTRACT["attributes"]}


# Sizes compare to a thousandth of the base unit, as store does: 254 mm is 10 in.
_BASE_UNIT_PLACES = 3


def in_base_unit(key: str, num: float, unit: str | None) -> float | None:
    """A quantity in its attribute's base unit (the rules file's first unit), as store works it
    out; None when the attribute is not converted or the unit is not one it converts."""
    factors: dict[str, float] = (RULES.get(key) or {}).get("unit_factors") or {}
    if unit is None or unit not in factors:
        return None
    return round(num / factors[unit], _BASE_UNIT_PLACES)


_READ_AS_BUILT = "status"
_STATED_TYPES = ("text", "enum", "quantity")


def stated_facts(network: str | None) -> tuple[str, ...]:
    return tuple(
        key
        for key, rule in RULES.items()
        if "section" in rule["feature_kinds"]
        and rule["value_type"] in _STATED_TYPES
        and (rule["value_type"] != "enum" or rule["enum_values"])
        and key != _READ_AS_BUILT
        and (rule["networks"] is None or network is None or network in rule["networks"])
    )


def _said(key: str) -> str:
    rule = RULES[key]
    if rule["value_type"] == "quantity":
        units: list[str] = rule.get("units") or []
        return (
            f"{key} (a number with its unit: {' or '.join(units)})"
            if units
            else f"{key} (a number)"
        )
    if rule["value_type"] == "enum":
        return f"{key} (one of: {', '.join(rule['enum_values'])})"
    return f"{key} (words)"


def facts_line(network: str | None) -> str:
    said = "; ".join(_said(key) for key in stated_facts(network))
    return (
        f"The facts a section of this network ({network or 'unknown'}) can have: {said}. "
        "Use these keys for a fact, never another network's."
    )


def fact_label(key: str) -> str:
    return key.replace("_", " ").capitalize()


def quantities(network: str | None) -> tuple[str, ...]:
    return tuple(k for k in stated_facts(network) if RULES[k]["value_type"] == "quantity")


_SIZE_WORDS = ("size", "pipe size")


def fact_words(network: str | None) -> dict[str, str]:
    words: dict[str, str] = {}
    for key in stated_facts(network):
        word = fact_label(key).lower()
        words[word] = key
        words[word[:-1] if word.endswith("s") else f"{word}s"] = key
    sized = quantities(network)
    if sized:
        for word in _SIZE_WORDS:
            words[word] = words[f"{word}s"] = sized[0]
    return words


ON_PIPELINE = ("name", "owner", "operator")
READ_FROM_PIPELINE = ("owner", "operator")
_TYPED = ("text", "quantity")


def on_section(network: str | None) -> tuple[str, ...]:
    return tuple(
        k
        for k in stated_facts(network)
        if RULES[k]["value_type"] in _TYPED and k not in ON_PIPELINE
    )


_UNIT_SPELLINGS = {
    "in": re.compile(r"^(\d+(?:\.\d+)?)\s*(?:-\s*)?(?:inch(?:es)?|in\.?|\"|”)$", re.IGNORECASE),
    "mm": re.compile(r"^(\d+(?:\.\d+)?)\s*(?:mm|millimet(?:er|re)s?)$", re.IGNORECASE),
    "kV": re.compile(r"^(\d+(?:\.\d+)?)\s*(?:-\s*)?(?:kv|kilovolts?)$", re.IGNORECASE),
}


def spelled(key: str, words: str) -> str:
    units: list[str] = (RULES.get(key) or {}).get("units") or []
    for unit in units:
        pattern = _UNIT_SPELLINGS.get(unit)
        if pattern and (m := pattern.match(words.strip())):
            return f"{m.group(1)} {unit}"
    return words


_UNITS_WRITTEN = (
    ("in", r"inch(?:es)?|in"),
    ("mm", r"mm|millimet(?:er|re)s?"),
    ("kV", r"kv|kilovolts?"),
)


UNIT_WORDS = {
    "in": ["inch", "inches", "in."],
    "mm": ["mm.", "millimeter", "millimeters", "millimetre", "millimetres"],
    "kV": ["kv.", "kilovolt", "kilovolts"],
}


def units_as_stored(text: str) -> str:
    for unit, written in _UNITS_WRITTEN:
        text = re.sub(rf"(?<=\d)(?: |-| - )?(?:{written})\b", f" {unit}", text, flags=re.IGNORECASE)
    return text


def words_pattern(words: Iterable[str]) -> str:
    return "|".join(re.escape(w) for w in sorted(words, key=len, reverse=True))


def fixed_for_life(key: str) -> bool:
    """Whether a section has one value of this attribute for its whole life (`fixed_for_life` in the rules file)."""
    return (RULES.get(key) or {}).get("fixed_for_life") is True


class RuleError(ValueError):
    """A claim store's rules do not allow, said as store says it."""


def check_claim(
    claim: Json,
    *,
    kind: str | None = None,
    network: str | None = None,
) -> None:
    """Raise RuleError when `claim` breaks store's rules for its attribute. `kind` and
    `network` are the feature's, checked when given."""
    key = str(claim.get("attribute"))
    rule = RULES.get(key)
    if rule is None:
        raise RuleError(f"{key} is not an attribute store knows")
    if kind is not None and kind not in rule["feature_kinds"]:
        raise RuleError(f"{key} does not apply to a {kind}")
    if network is not None and rule["networks"] is not None and network not in rule["networks"]:
        raise RuleError(f"{key} does not apply to the {network} network")
    value_type = rule["value_type"]
    needs = {
        "text": "value_text",
        "enum": "value_text",
        "quantity": "value_num",
        "geometry": "value_geom",
        "feature": "value_feature",
    }[value_type]
    if claim.get(needs) is None:
        raise RuleError(f"{key} needs a {value_type} value")
    # Each limit is set only on the value type it is for: enum words on an enum, units
    # and a lower bound on a quantity (test_each_limit_sits_only_on_its_own_value_type).
    words = rule["enum_values"]
    if words is not None and claim["value_text"] not in words:
        raise RuleError(f"{claim['value_text']} is not a value of {key} ({', '.join(words)})")
    units = rule["units"]
    if units is not None and claim.get("value_unit") not in units:
        raise RuleError(f"{key} needs a unit, one of ({', '.join(units)})")
    minimum = rule["min_value"]
    if minimum is not None and claim["value_num"] <= minimum:
        raise RuleError(f"{key} must be more than {minimum:g}")


def check_bundle(bundle: Json) -> None:
    """Check every claim in a bundle; the first that breaks a rule raises."""
    for claim in bundle.get("claims", []):
        check_claim(claim)


_NUMBER_AND_UNIT = re.compile(r"^(-?\d+(?:\.\d+)?)\s*(.*)$")


def _read_text(rule: Json, text: str) -> Json:
    if not text:
        raise RuleError("Give a value.")
    return {"value_text": text}


def _read_quantity(rule: Json, text: str) -> Json:
    units = rule["units"]
    example = f"12{' ' + units[0] if units else ''}"
    match = _NUMBER_AND_UNIT.match(text)
    if not match:
        raise RuleError(f"Give a number{' and a unit' if units else ''}, like {example}.")
    value = float(match.group(1))
    unit = match.group(2).strip() or None
    if units and unit not in units:
        raise RuleError(f"Give the unit: {' or '.join(units)}.")
    if rule["min_value"] is not None and value <= rule["min_value"]:
        raise RuleError(f"Must be more than {rule['min_value']:g}.")
    return {"value_num": value, "value_unit": unit}


# How each typed value type is read; the others are drawn or chosen, never typed.
_READERS = {"text": _read_text, "quantity": _read_quantity}


def found_value(record: Json) -> Json:
    """A finding's value as store holds it, by the attribute's kind of value."""
    normalized = record["normalized"]
    kind = RULES[record["store_key"]]["value_type"]
    if kind == "quantity":
        # cite's own size rule gives inches; any other number comes with its unit, if any.
        inches = normalized.get("inches")
        if inches is not None:
            return {"value_num": float(inches), "value_unit": "in"}
        return {"value_num": float(normalized["number"]), "value_unit": normalized.get("unit")}
    if kind == "enum":
        return {"value_text": normalized["choice"]}
    return {"value_text": record["finding"]["value"]}


def read_typed(key: str, text: str) -> Json:
    """Typed text as a claim's value, read as Studio's Edit window reads it
    (`frontend/src/data/edit-rules.ts`, `readTyped`), with the same words for a mistake.
    Raises RuleError with them."""
    rule = RULES.get(key)
    reader = _READERS.get(rule["value_type"]) if rule else None
    if rule is None or reader is None:
        raise RuleError(f"{key} is not typed.")
    return reader(rule, text.strip())
