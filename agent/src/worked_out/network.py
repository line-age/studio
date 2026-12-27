"""Questions across the whole network: which sections match a rule, counted and named.

Worked out by code from store's listing of drawn sections; never a claim. The rule is
said in the sentence, so a count is never read without what was counted. Rules combine
with "and". A listing that was cut off is said to be cut off: a count is never passed
off as the whole when it may not be.
"""

from collections.abc import Callable
from dataclasses import dataclass

from src.answer.render import feature_name
from src.answer.schemas import WorkedOut
from src.clients import screen_commands
from src.clients.store_client import objects_in
from src.clients.value_rules import RULES, RuleError, in_base_unit, read_typed, stated_facts
from src.json_types import Json
from src.worked_out import facts, geometry, places, states

# Near a town, unless the person says how far: this many km of the drawn line.
NEAR_KM = 5.0
# How many matching sections are named in the sentence; the rest are counted.
NAMED = 10


class Found:
    """One drawn section, from the rows store lists for it."""

    def __init__(self, section_id: str, rows: list[Json]) -> None:
        props = [r["properties"] for r in rows]
        self.id = section_id
        self.label = next((p["label"] for p in props if p.get("label")), None)
        years = [int(p["time_start"][:4]) for p in props if p.get("time_start")]
        self.first = min(years) if years else None
        self.line_id = next((p["line_id"] for p in props if p.get("line_id")), None)
        # A claim waiting for review, as Studio counts it (claimWaiting): a cited candidate
        # with a value, per fact, from the summary. Without the summary only store's
        # has_candidates is there, which also counts uncited ones.
        summaries = [p["candidates"] for p in props if isinstance(p.get("candidates"), dict)]
        self.waiting = (
            any(n for counts in summaries for n in counts.values())
            if summaries
            else any(p.get("has_candidates") for p in props)
        )
        self.end = next((p["end_status"] for p in props if p.get("end_status")), None)
        # Per attribute, its accepted claims and how many candidates wait: only where
        # store's list was asked for its summary, and serves it.
        self.summarised = any("accepted" in p for p in props)
        self.accepted: dict[str, list[Json]] = (
            next((p["accepted"] for p in props if p.get("accepted")), None) or {}
        )
        self.candidates: dict[str, int] = (
            next((p["candidates"] for p in props if p.get("candidates")), None) or {}
        )
        self.lines = [line for r in rows for line in geometry.lines_of(r.get("geometry"))]

    @property
    def name(self) -> str:
        return feature_name({"id": self.id, "kind": "section", "label": self.label})

    @property
    def km(self) -> float:
        return geometry.length_m(self.lines) / 1_000

    @property
    def selects(self) -> list[str]:
        """The sections a click on this one selects: itself."""
        return [self.id]

    def stub(self) -> Json:
        """Enough of the section for an answer to name it and link to it."""
        return {"id": self.id, "kind": "section", "label": self.label, "claims": [], "links": []}


def sections_of(rows: list[Json]) -> list[Found]:
    by_id: dict[str, list[Json]] = {}
    for row in rows:
        by_id.setdefault(row["properties"]["section_id"], []).append(row)
    return sorted((Found(sid, group) for sid, group in by_id.items()), key=lambda f: f.name)


def state_named(words: str) -> str | None:
    """The state a person named, as the boundaries file spells it; None if there is none."""
    wanted = words.strip().lower()
    return next((s.name for s in states.all_states() if s.name.lower() == wanted), None)


@dataclass(frozen=True)
class Rules:
    """What find_sections was asked for: each rule given narrows the sections, all
    together. `state` is as store spells it (`state_named`)."""

    lacking: str | None = None
    first_shown: int | None = None
    state: str | None = None
    in_pipeline: bool | None = None
    proposal_waiting: bool | None = None
    end: str | None = None
    longer_than_km: float | None = None
    shorter_than_km: float | None = None
    # A span of years of the map that first shows them, either end open.
    first_shown_from: int | None = None
    first_shown_to: int | None = None
    # Near a town: its drawn line within `within_km` of it (`town_named`).
    near: places.Place | None = None
    within_km: float = NEAR_KM
    # Any attribute of the rules file, compared (`where_named`).
    where: tuple["Where", ...] = ()
    # Each pipeline's accepted claims by attribute, for a fact a section reads from its
    # pipeline when it has none of its own.
    lines: dict[str, dict[str, list[Json]]] | None = None


Test = Callable[["Found"], bool]


@dataclass(frozen=True)
class Setting:
    """A rule as a setting of Studio's Filters panel or its switch: which filter, and
    its value or its span. Studio checks it means the same there before it sets it."""

    filter: str | None
    value: str | None = None
    low: float | None = None
    high: float | None = None
    # The filter row that says the same (`fact`, `comparison`, `values`); a rule on an
    # attribute only. `kept`: why no row says it.
    fact: str | None = None
    comparison: str | None = None
    values: tuple[str, ...] = ()
    kept: str | None = None

    def __post_init__(self) -> None:
        # Only a filter of the catalogue (contract/screen-commands.json) is ever named.
        if self.filter is not None:
            screen_commands.a_filter(self.filter)


@dataclass(frozen=True)
class Part:
    """One rule given: its words, its test of one section, and the filter that says
    the same on the screen; None when Studio has no such filter."""

    words: str
    test: Test
    setting: Setting | None = None


def parts(rules: Rules, lacking_ids: set[str] | None = None) -> list[Part]:
    """Each rule given, in the order they are said: its words and its test of one
    section. `lacking_ids` are the sections store lists as lacking `rules.lacking`."""
    out: list[Part] = []

    def add(words: str, test: Test, setting: Setting | None = None) -> None:
        out.append(Part(words, test, setting))

    if rules.lacking:
        lacking = lacking_ids or set()
        add(
            f"with no known {rules.lacking}",
            lambda s: s.id in lacking,
            Setting("lacking", value=rules.lacking),
        )
    if rules.first_shown is not None:
        add(
            f"first shown on the {rules.first_shown} map",
            lambda s: s.first == rules.first_shown,
            Setting("first_shown", low=rules.first_shown, high=rules.first_shown),
        )
    if rules.state:
        add(
            f"in {rules.state}",
            lambda s: rules.state in states.states_of(s.lines),
            Setting("state", value=rules.state),
        )
    if rules.in_pipeline is not None:
        add(
            "in a pipeline" if rules.in_pipeline else "in no pipeline",
            lambda s: bool(s.line_id) == rules.in_pipeline,
            # The switch has Unplaced. Its Pipelines side lists pipelines, proposed
            # ones too, and pauses the filters about a section: not the same rule.
            None if rules.in_pipeline else Setting("pipeline", value="none"),
        )
    if rules.proposal_waiting:
        add(
            "with a claim waiting for review",
            lambda s: s.waiting,
            Setting("proposal_waiting"),
        )
    if end := rules.end:
        add(
            END_WORDS[end],
            lambda s: s.end == END_STATUS[end],
            Setting("proposed_end") if end == "proposed" else None,
        )
    if (longer := rules.longer_than_km) is not None:
        add(
            f"longer than {longer:g} km as drawn",
            lambda s: bool(s.lines) and s.km > longer,
            Setting("length", low=longer),
        )
    if (shorter := rules.shorter_than_km) is not None:
        add(
            f"shorter than {shorter:g} km as drawn",
            lambda s: bool(s.lines) and s.km < shorter,
            Setting("length", high=shorter),
        )
    if rules.first_shown_from is not None or rules.first_shown_to is not None:
        low, high = rules.first_shown_from, rules.first_shown_to
        if low is not None and high is not None:
            words = f"first shown on a map of {low} to {high}"
        elif low is not None:
            words = f"first shown on a map of {low} or later"
        else:
            words = f"first shown on a map of {high} or earlier"
        add(
            words,
            lambda s: (
                s.first is not None
                and (low is None or s.first >= low)
                and (high is None or s.first <= high)
            ),
            Setting("first_shown", low=low, high=high),
        )
    if rules.near is not None:
        town = rules.near
        near = f"within {rules.within_km:g} km of {town.name}, {places.STATE_NAMES[town.state]} as drawn"
        add(
            near,
            lambda s: (
                bool(s.lines) and geometry.to_line(town.point, s.lines) <= rules.within_km * 1_000
            ),
        )
    for rule in rules.where:
        add(rule.words, _where_test(rule, rules.lines or {}), rule.setting)
    return out


# What a rule on an attribute may compare, by the kind of its value (R39).
BY_TYPE = {
    "text": ("is", "is_not", "contains"),
    "enum": ("is", "is_not"),
    "quantity": ("is", "at_least", "at_most", "between"),
}
ANY_TYPE = ("unknown", "known", "proposal_waiting", "disagree")


def _a(word: str) -> str:
    return f"{'an' if word[:1] in 'aeiou' else 'a'} {word}"


@dataclass(frozen=True)
class Where:
    """One rule on an attribute, checked: the attribute's key, the comparison, and the
    value as the rules file reads it (a quantity as number and unit)."""

    attribute: str
    comparison: str
    text: str | None = None
    num: float | None = None
    num_to: float | None = None
    unit: str | None = None

    @property
    def words(self) -> str:
        key = self.attribute
        amount = f"{self.num:g} {self.unit}".strip() if self.num is not None else ""
        return {
            "is": f"whose {key} is {self.text or amount}",
            "is_not": f"whose {key} is not {self.text}",
            "contains": f'whose {key} contains "{self.text}"',
            "at_least": f"with {_a(key)} of at least {amount}",
            "at_most": f"with {_a(key)} of at most {amount}",
            "between": f"with {_a(key)} of {self.num:g} to {self.num_to:g} {self.unit}".strip()
            if self.num is not None and self.num_to is not None
            else "",
            "unknown": f"whose {key} is Unknown",
            "known": f"with a known {key}",
            "proposal_waiting": f"with {_a(key)} proposed and not decided",
            "disagree": f"whose sources disagree about its {key}",
        }[self.comparison]

    @property
    def setting(self) -> Setting:
        """The filter of Studio's that says the same, where it has one, and the filter
        row that does. The Agent's `known` is not the row "is cited" (a value only
        proposed is not known), and `disagree` has no row: both stay words, kept."""
        legacy: Setting | None = None
        if self.comparison == "unknown":
            legacy = Setting("lacking", value=self.attribute)
        elif self.comparison == "is" and self.attribute == "owner":
            legacy = Setting("company", value=self.text)
        row = self._row()
        return Setting(
            legacy.filter if legacy else None,
            value=legacy.value if legacy else None,
            low=row.low,
            high=row.high,
            fact=row.fact,
            comparison=row.comparison,
            values=row.values,
            kept=row.kept,
        )

    def _row(self) -> Setting:
        key = self.attribute
        amount = (f"{self.num:g} {self.unit}".strip(),) if self.num is not None else ()
        match self.comparison:
            case "is" | "is_not" | "contains":
                words = (self.text,) if self.text is not None else amount
                spelled = self.comparison.replace("_", "-")
                return Setting(None, fact=key, comparison=spelled, values=words)
            case "at_least":
                return Setting(None, fact=key, comparison="at-least", low=self.num)
            case "at_most":
                return Setting(None, fact=key, comparison="at-most", high=self.num)
            case "between":
                return Setting(None, fact=key, comparison="between", low=self.num, high=self.num_to)
            case "unknown":
                return Setting(None, fact=key, comparison="unknown")
            case "proposal_waiting":
                return Setting(None, fact=key, comparison="proposal-waiting")
            case "known":
                return Setting(None, kept="Studio has no filter for a value that is known.")
            case _:
                return Setting(None, kept="Studio has no filter for sources that disagree.")


def lackable(network_key: str | None) -> tuple[str, ...]:
    return stated_facts(network_key)


def attributes_for(network_key: str | None) -> list[str]:
    """The attributes a section of this network can be found by: those of the rules
    file with words, a list of words or a quantity for a value. Geometry is left out,
    and a list with no words in it yet."""
    return [
        key
        for key, rule in RULES.items()
        if "section" in rule["feature_kinds"]
        and rule["value_type"] in BY_TYPE
        and (rule["value_type"] != "enum" or rule["enum_values"])
        and (rule["networks"] is None or network_key is None or network_key in rule["networks"])
    ]


def where_named(
    attribute: str,
    comparison: str,
    value: str | None,
    value_to: str | None,
    network_key: str | None,
) -> Where | str:
    """One rule on an attribute as the model gave it, checked against the rules file as
    the Edit form checks a value (R41, R43); or the line saying what is allowed."""
    allowed = attributes_for(network_key)
    key = attribute.strip().lower()
    if key not in allowed:
        return f"{attribute} is not something sections are found by. It is one of: {', '.join(allowed)}."
    kind = RULES[key]["value_type"]
    compare = (*BY_TYPE[kind], *ANY_TYPE)
    if comparison not in compare:
        return f"{key} is compared by one of: {', '.join(compare)}."
    if comparison in ANY_TYPE:
        return Where(key, comparison)
    text = (value or "").strip()
    if not text:
        return f"Give the value {key} is compared with."
    if kind == "text":
        return Where(key, comparison, text=text)
    if kind == "enum":
        words = RULES[key]["enum_values"]
        spelled = text.lower().replace(" ", "_")
        if spelled not in words:
            return f"{key} is one of: {', '.join(words)}."
        return Where(key, comparison, text=spelled)
    try:
        low = read_typed(key, text)
        high = read_typed(key, value_to.strip()) if comparison == "between" and value_to else None
    except RuleError as error:
        return str(error)
    if comparison == "between":
        if high is None:
            return "Give both ends of the span."
        if high.get("value_unit") != low.get("value_unit") or high["value_num"] < low["value_num"]:
            return "Give both ends in the same unit, the smaller first."
        return Where(
            key, comparison, None, low["value_num"], high["value_num"], low.get("value_unit")
        )
    return Where(key, comparison, num=low["value_num"], unit=low.get("value_unit"))


def accepted_by_key(feature: Json) -> dict[str, list[Json]]:
    """A pipeline's accepted claims by attribute, newest first, as a section reads them."""
    out: dict[str, list[Json]] = {}
    claims = [c for c in objects_in(feature, "claims") if c.get("status") == "accepted"]
    for claim in sorted(claims, key=lambda c: c.get("created_at") or "", reverse=True):
        out.setdefault(claim["attribute_key"], []).append(claim)
    return out


def _same(a: str, b: str) -> bool:
    """Text is matched without regard to capitals and outer spaces, and no further (R42)."""
    return a.strip().casefold() == b.strip().casefold()


def claims_of(
    section: "Found", key: str, lines: dict[str, dict[str, list[Json]]]
) -> list[facts.Stated]:
    """The claims behind a section's row for `key`: its own, or its pipeline's."""
    line = lines.get(section.line_id or "", {}).get(key)
    return facts.of_section(key, section.accepted.get(key) or [], line)


def _where_test(rule: Where, lines: dict[str, dict[str, list[Json]]]) -> Test:
    key, how = rule.attribute, rule.comparison

    def now(section: "Found") -> list[facts.Stated]:
        # A status a map alone supports says the line was drawn, not what state it was in.
        return [s for s in facts.holding(key, claims_of(section, key, lines)) if not s.map_only]

    def base(num: float, unit: str | None) -> float | None:
        converted = in_base_unit(key, num, unit)
        if converted is not None:
            return converted
        return num if unit == rule.unit else None

    low = base(rule.num, rule.unit) if rule.num is not None else None
    high = base(rule.num_to, rule.unit) if rule.num_to is not None else None

    def amounts(section: "Found") -> list[float]:
        # Studio's rule (`numberOf` in facts.ts): while the sources disagree a quantity
        # is compared by the number of the one that holds now, the one its row shows,
        # as Studio's filter does.
        found = (base(s.num, s.unit) for s in now(section) if s.num is not None)
        return [n for n in found if n is not None]

    tests: dict[str, Test] = {
        "unknown": lambda s: not claims_of(s, key, lines),
        "known": lambda s: bool(claims_of(s, key, lines)),
        "proposal_waiting": lambda s: s.candidates.get(key, 0) > 0,
        "disagree": lambda s: facts.disagree(key, claims_of(s, key, lines)),
        "contains": lambda s: any(
            (rule.text or "").casefold() in v.value.casefold() for v in now(s)
        ),
        "is_not": lambda s: (
            bool(now(s)) and not any(_same(v.value, rule.text or "") for v in now(s))
        ),
        "at_least": lambda s: any(n >= (low or 0) for n in amounts(s)),
        "at_most": lambda s: any(n <= (low or 0) for n in amounts(s)),
        "between": lambda s: any((low or 0) <= n <= (high or 0) for n in amounts(s)),
        "is": (
            (lambda s: any(n == low for n in amounts(s)))
            if rule.num is not None
            else (lambda s: any(_same(v.value, rule.text or "") for v in now(s)))
        ),
    }
    return tests[how]


def spellings(sections: list["Found"], rules: Rules, lacking_ids: set[str] | None) -> list[Json]:
    """Nothing is X, and other values contain X: each such value with the sections it
    finds under the other rules (R42). Two spellings are never taken for one."""
    given = parts(rules, lacking_ids)
    lines = rules.lines or {}
    out: list[Json] = []
    for index, rule in enumerate(rules.where):
        if (
            rule.comparison != "is"
            or rule.text is None
            or RULES[rule.attribute]["value_type"] != "text"
        ):
            continue
        mine = len(given) - len(rules.where) + index
        others = [p for i, p in enumerate(given) if i != mine]
        if any(given[mine].test(s) for s in sections):
            continue
        by_value: dict[str, list[str]] = {}
        for s in sections:
            if not all(p.test(s) for p in others):
                continue
            for v in facts.holding(rule.attribute, claims_of(s, rule.attribute, lines)):
                if rule.text.casefold() in v.value.casefold():
                    by_value.setdefault(v.value, []).append(s.id)
        out += [
            {"words": f"whose {rule.attribute} is {value}", "ids": ids}
            for value, ids in sorted(by_value.items(), key=lambda item: (-len(item[1]), item[0]))
        ]
    return out


def find(
    sections: list[Found], rules: Rules, lacking_ids: set[str] | None = None
) -> tuple[list[Found], list[str]]:
    """The sections every given rule holds for, and the rules in words."""
    given = parts(rules, lacking_ids)
    found = [s for s in sections if all(part.test(s) for part in given)]
    return found, [part.words for part in given]


# The rule said when none was given: every section there is.
EVERY = "in the network"


def found_set(
    sections: list[Found],
    found: list[Found],
    rules: Rules,
    lacking_ids: set[str] | None,
    cut: bool,
) -> Json:
    """The whole found set by id, with its rule in words: what the screen may select.
    Nothing found by several rules together: each rule alone too, so the person sees
    which one emptied it."""
    given = parts(rules, lacking_ids)
    alone = (
        [{"words": p.words, "ids": [s.id for s in sections if p.test(s)]} for p in given]
        if not found and len(given) > 1
        else []
    )
    return {
        "ids": [s.id for s in found],
        "rule": " and ".join(p.words for p in given) or EVERY,
        "parts": alone + ([] if found else spellings(sections, rules, lacking_ids)),
        "cut": cut,
        # Each rule as the filter that says the same on the screen, or none.
        "settings": [{"words": p.words, "setting": p.setting} for p in given],
    }


def town_named(
    words: str, sections: list[Found], within_km: float | None = None
) -> places.Place | str:
    """The town a person named ("Moffat", "Moffat, Colorado", "Moffat, CO"), or why
    there is none. A name in several states is the one near the network, when only one
    is; otherwise the person is asked which."""
    within_km = NEAR_KM if within_km is None else within_km
    name, _, state = (part.strip() for part in words.partition(","))
    group = places.named(name, state or None)
    if not group:
        where = f" in {state}" if state else ""
        return f"There is no town called {name}{where} in the list of US towns."
    if len(group) == 1:
        return group[0]
    lines = [line for s in sections for line in s.lines]
    near = [p for p in group if lines and geometry.to_line(p.point, lines) <= within_km * 1_000]
    if len(near) == 1:
        return near[0]
    candidates = near or group
    states_ = sorted({places.STATE_NAMES[p.state] for p in candidates})
    if len(states_) == 1:
        # Two towns of one name in one state: naming the state again cannot tell them
        # apart. The one nearest the network, when there is a network to measure from.
        if lines:
            return min(candidates, key=lambda p: geometry.to_line(p.point, lines))
        return (
            f"There are {len(candidates)} towns called {name} in {states_[0]}, and I cannot "
            "tell which is meant. Name another town near it."
        )
    listed = ", ".join(states_[:-1]) + " and " + states_[-1]
    return (
        f"There are towns called {name} in {listed}. Ask which, then give it as "
        f'"{name}, {states_[0]}".'
    )


# An end as a person asks for it, as store marks it, and as it is said.
END_STATUS = {"proposed": "proposed", "no_longer_shown": "confirmed"}
END_WORDS = {
    "proposed": "with an end proposed, not decided yet",
    "no_longer_shown": "no longer shown on a later map",
}


class Pipeline:
    """One pipeline, with how its sections are linked to it."""

    def __init__(self, feature: Json, confirmed: int, proposed: int) -> None:
        self.feature, self.id = feature, feature["id"]
        self.confirmed, self.proposed = confirmed, proposed
        name = feature_name(feature)
        self.name = name if name.startswith("pipeline ") else f"the pipeline {name}"

    def lacks(self, attribute: str) -> bool:
        return not any(
            c["attribute_key"] == attribute and c["status"] == "accepted"
            for c in objects_in(self.feature, "claims")
        )

    def owners(self) -> list[str]:
        """Who owns it now, as its row shows it."""
        claims = [
            stated
            for c in objects_in(self.feature, "claims")
            if c["attribute_key"] == "owner" and c["status"] == "accepted"
            if (stated := facts.stated("owner", c)) is not None
        ]
        return [s.value for s in facts.holding("owner", claims)]


def owners_named(pipelines: list[Pipeline], name: str) -> tuple[str, list[str]]:
    """The owner as the lines hold the name, whatever its capitals; and, when no line has it,
    the owners whose name contains it."""
    asked = name.strip()
    held = sorted({owner for p in pipelines for owner in p.owners()})
    exact = next((o for o in held if o.casefold() == asked.casefold()), None)
    if exact is not None:
        return exact, []
    return asked, [o for o in held if asked.casefold() in o.casefold()]


def pipelines_matching(
    pipelines: list[Pipeline],
    lacking: str | None,
    proposed_only: bool | None,
    owner: str | None = None,
) -> list[Pipeline]:
    """The pipelines a rule finds: owned by one company, lacking a fact, only proposed, or
    every one."""
    found = pipelines
    if owner:
        found = [p for p in found if owner in p.owners()]
    if lacking:
        found = [p for p in found if p.lacks(lacking)]
    if proposed_only is not None:
        found = [p for p in found if (p.confirmed == 0) == proposed_only]
    return found


def pipeline_rule_words(
    lacking: str | None, proposed_only: bool | None, owner: str | None = None
) -> list[str]:
    """The rule a pipeline was found by, in words; none for every pipeline."""
    words: list[str] = []
    if owner:
        words.append(f"owned by {owner}")
    if lacking:
        words.append(f"with no known {lacking}")
    if proposed_only is not None:
        words.append(
            "only proposed, with no section decided yet"
            if proposed_only
            else "with at least one section decided"
        )
    return words


def pipelines_fact(
    pipelines: list[Pipeline],
    lacking: str | None,
    proposed_only: bool | None,
    cut: bool,
    handle: Callable[[], str],
    owner: str | None = None,
) -> WorkedOut:
    """Pipelines that match a rule, counted and named; with no rule, how many there are.
    Only pipelines some section is linked to, or proposed for, can be found."""
    total = len(pipelines)
    found = pipelines_matching(pipelines, lacking, proposed_only, owner)
    words = pipeline_rule_words(lacking, proposed_only, owner)
    if not words:
        only = sum(1 for p in pipelines if p.confirmed == 0)
        text = f"The network has {total} pipelines, {only} of them only proposed."
        named: list[Pipeline] = []
    else:
        text = f"Pipelines {' and '.join(words)}: {len(found)} of the {total} in the network."
        named = found[:NAMED]
        names = ", ".join(p.name for p in named)
        if len(found) == 1:
            text += f" It is {names}."
        elif 1 < len(found) <= NAMED:
            text += f" They are: {names}."
        elif found:
            text += f" The first {NAMED} are: {names}."
    if cut:
        text += " The list was cut off, so there may be more."
    return WorkedOut(handle=handle(), what="network", text=text, rests_on=[p.id for p in named])


def only_proposed(found: list[Found], gaps: set[str]) -> str:
    said = ""
    for key in sorted(gaps):
        n = sum(s.candidates.get(key, 0) > 0 for s in found)
        if n:
            word = key.replace("_", " ")
            said += (
                f" {n} of them {'has' if n == 1 else 'have'} a proposed {word}, not decided yet."
            )
    return said


def network_fact(
    sections: list[Found],
    found: list[Found],
    words: list[str],
    cut: bool,
    handle: Callable[[], str],
) -> WorkedOut:
    total = len(sections)
    if not words:
        text = f"The network has {total} sections."
        named: list[Found] = []
    else:
        text = f"Sections {' and '.join(words)}: {len(found)} of the {total} in the network."
        named = found[:NAMED]
        names = ", ".join(s.name for s in named)
        if len(found) == 1:
            text += f" It is {names}."
        elif 1 < len(found) <= NAMED:
            text += f" They are: {names}."
        elif found:
            text += f" The first {NAMED} are: {names}."
    if cut:
        text += " The list of sections was cut off, so there may be more."
    return WorkedOut(handle=handle(), what="network", text=text, rests_on=[s.id for s in named])
