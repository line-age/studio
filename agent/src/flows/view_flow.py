"""A change to the view asked for in words: what the screen shows, never the data.

Code, never the model, reads what the person told the Agent to do (select, add, narrow,
take away, filter, clear the filters, move the map). The model only picks the rule, by calling find_sections; the
set that tool found becomes a `view_change` for Studio to make as a click would. A
question is never a command: it gets the same set as a button under its answer. Words
code cannot place default to a question, so nothing on the screen moves by a guess.
Studio words the line the person reads, with its own counts: only it knows which
sections the screen shows.
"""

import re
from dataclasses import dataclass
from typing import Any, Literal
from uuid import uuid4

from src.answer.schemas import Fit, FoundPart, Question, Setting, Statement, ViewChange
from src.worked_out import network, places, states

Kind = Literal["replace", "add", "narrow", "drop", "filter", "clear", "zoom"]


@dataclass(frozen=True)
class Intent:
    """What the person told the Agent to do to the view; `place` for zoom."""

    kind: Kind
    place: str = ""


LINES = {
    # Told to select, and no rule found a set (R5).
    "no_rule": (
        "Nothing was selected. I can select sections only by a rule I can check: where "
        "they are, the map that first shows them, a pipeline or none, a fact not known "
        "yet, a proposal waiting, a diameter, an end, a length, near a town."
    ),
    # Told to filter, and no rule found a set.
    "no_rule_filter": (
        "No filter was set. I can filter only by a rule I can check and Studio has a "
        "filter for: a state, the map that first shows them, no pipeline, a fact not "
        "known yet, a proposal waiting, a diameter, a proposed end, a length."
    ),
    "no_place": (
        "I can move the map to a US state by its full name, to a town, or to what is "
        "attached. I could not place that."
    ),
}

_POLITE = r"(?:(?:please|now|then|and|ok(?:ay)?|so)[,\s]+|(?:can|could|would|will)\s+you\s+(?:please\s+)?)*"
# "Add these to the pipeline X" is a change to the data (change_flow.py), never this.
_TO_A_PIPELINE = re.compile(
    r"\bto\s+(?:the\s+|a\s+|that\s+|this\s+|its\s+)?(?:pipe)?line\b|\bto\s+it\b", re.IGNORECASE
)
_OF_THE_SELECTION = (
    r"(?:of|from|among|in)\s+(?:these|those|them|the\s+selection|the\s+selected(?:\s+ones)?)"
)
_VERBS: tuple[tuple[Kind, re.Pattern[str]], ...] = (
    (
        "narrow",
        re.compile(
            rf"^{_POLITE}(?:{_OF_THE_SELECTION}\b|narrow\b|keep\s+only\b|only\s+keep\b|"
            rf"(?:select|highlight)\s+only\b.*\b{_OF_THE_SELECTION}\b)",
            re.IGNORECASE,
        ),
    ),
    (
        "drop",
        re.compile(
            rf"^{_POLITE}(?:drop|deselect|unselect|untick|exclude|leave\s+out|take\s+away|"
            r"take\s+out|remove)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "add",
        re.compile(
            rf"^{_POLITE}(?:also\s+(?:add|select|highlight|include)|add|include|"
            r"(?:select|highlight)\b.*\b(?:too|as\s+well)[.!]*$)\b",
            re.IGNORECASE,
        ),
    ),
    ("replace", re.compile(rf"^{_POLITE}(?:select|highlight|tick|pick\s+out)\b", re.IGNORECASE)),
)
# Only every filter at once is cleared here: "remove the filter on state" is not this.
# "Filter" and "show only" set the Filters panel and leave the selection (R46). "Show
# me" stays a question: it gets a button.
_FILTER = re.compile(rf"^{_POLITE}(?:filter\b|show\s+only\b|only\s+show\b)", re.IGNORECASE)
_CLEAR = re.compile(
    rf"^{_POLITE}(?:clear|reset|remove|drop|turn\s+off|take\s+off)\s+(?:all\s+)?"
    r"(?:(?:of\s+)?(?:the|my|these|those)\s+)?(?:all\s+)?filters?[.!?\s]*$",
    re.IGNORECASE,
)
_ZOOM = re.compile(
    rf"^{_POLITE}(?:zoom|pan|fly|go|jump|move(?:\s+the\s+map)?|take\s+me|centre(?:\s+the\s+map)?|"
    r"center(?:\s+the\s+map)?|fit(?:\s+the\s+map)?)\s+(?:in\s+|out\s+)?(?:to|on|onto|into|over)\s+"
    r"(?P<place>.+?)[.!\s]*$",
    re.IGNORECASE,
)
_HERE = re.compile(
    r"^(?:this|it|that|these|those|them|here)(?:\s+(?:one|section|sections|pipeline|line))?$",
    re.IGNORECASE,
)
_SELECTION = re.compile(
    r"^(?:the\s+|my\s+)?(?:selection|selected(?:\s+(?:ones|sections))?)$", re.IGNORECASE
)
_PLACE_LEAD = re.compile(r"^(?:the\s+)?(?:state\s+of\s+|town\s+of\s+|city\s+of\s+)?", re.IGNORECASE)
# A town is a point: the map shows this far around it, in degrees.
_TOWN_MARGIN = 0.25


def read_intent(words: str) -> Intent | None:
    """What the person told the Agent to do to the view, or None: a question, or
    anything code cannot place. Only the words that open the message count, so "how do
    I select several sections?" stays a question."""
    said = " ".join(words.split())
    zoom = _ZOOM.match(said)
    if zoom:
        return Intent("zoom", zoom.group("place").strip().strip("\"'"))
    if _CLEAR.match(said):
        return Intent("clear")
    if _FILTER.match(said):
        return Intent("filter")
    for kind, pattern in _VERBS:
        if pattern.search(said):
            if kind in ("add", "drop") and _TO_A_PIPELINE.search(said):
                return None
            if kind == "drop" and re.search(
                r"\bfrom\s+(?:the\s+|its\s+|their\s+)?(?:pipe)?line\b", said, re.IGNORECASE
            ):
                return None
            return Intent(kind)
    return None


def note_for(question: Question, intent: Intent | None) -> str:
    """What the model is told about the selection, so "these" has a meaning and a
    command is answered by finding the set. Counts and code's own words only."""
    view = question.view
    lines = []
    if view is not None and view.selected:
        by = f", selected by the rule: {view.selected_by}" if view.selected_by else ""
        lines.append(
            f'On the screen, {view.selected} sections are selected{by}. "These" and '
            '"of these" mean them. You cannot read them; Studio holds them.'
        )
    if intent is not None:
        does = (
            "filter the screen to some sections"
            if intent.kind == "filter"
            else "change which sections are selected"
        )
        made = "sets the filters" if intent.kind == "filter" else "makes the selection"
        lines.append(
            f"The person is telling you to {does}. Call "
            "find_sections once, with the rule their words give"
            + (
                " (only the new rule: Studio takes it to the selection)"
                if intent.kind in ("add", "narrow", "drop")
                else ""
            )
            + f", then answer with its result as usual. Code {made} from what "
            "the tool found; never say you cannot."
        )
    return ("\n\n" + "\n".join(lines)) if lines else ""


def latest_found(artifacts: list[dict[str, Any]]) -> dict[str, Any] | None:
    """The set the last find_sections of this turn found, or None."""
    return next((a["found"] for a in reversed(artifacts) if a.get("found")), None)


def change_of(found: dict[str, Any], intent: Intent | None) -> Statement | None:
    """The view change for a found set. Told to: for Studio to make at once. Asked: a
    button, and only when there is something to press."""
    ids, parts = found["ids"], found.get("parts") or []
    if intent is None and not ids and not parts:
        return None
    filtering = intent is not None and intent.kind == "filter"
    view = ViewChange(
        id=str(uuid4()),
        told=intent is not None,
        select=None if filtering else (intent.kind if intent is not None else "replace"),
        section_ids=ids,
        rule=found["rule"],
        cut_short=bool(found.get("cut")),
        parts=[FoundPart(words=p["words"], section_ids=p["ids"]) for p in parts],
        filter="set" if filtering else None,
        settings=[_setting(p) for p in found.get("settings") or []],
    )
    return Statement(kind="view_change", text=_said(view), view=view)


def _setting(part: dict[str, Any]) -> Setting:
    """One part of the rule for Studio: its words, and its filter when it has one."""
    setting = part["setting"]
    if setting is None:
        return Setting(words=part["words"])
    return Setting(
        words=part["words"],
        filter=setting.filter,
        value=setting.value,
        low=setting.low,
        high=setting.high,
    )


def clear() -> Statement:
    """Every filter off, for Studio to do. No model, no store."""
    view = ViewChange(id=str(uuid4()), told=True, filter="clear")
    return Statement(kind="view_change", text="Told Studio to clear the filters.", view=view)


def _said(view: ViewChange) -> str:
    """The change as the chat's history keeps it. Studio shows its own line."""
    n = len(view.section_ids)
    found = f"Found {n} section{'' if n == 1 else 's'} {view.rule}"
    if view.filter == "set":
        return f"{found}, for Studio to set its filters to."
    if not view.told:
        return f"{found}, offered to select."
    does = {
        "replace": "to select",
        "add": "to add to the selection",
        "narrow": "to narrow the selection to",
        "drop": "to take out of the selection",
    }[view.select or "replace"]
    return f"{found}, for Studio {does}."


def zoom(question: Question, place: str, sections: Any) -> Statement:
    """Move the map: to what is attached, the selection, a state or a town. `sections`
    gives the network's drawn sections when a town's name is in several states (the one
    near the network is meant). No model."""
    if _HERE.match(place):
        ids = list(dict.fromkeys(i.id for i in question.about if i.kind == "section" and i.id))
        pipeline = next((i.id for i in question.about if i.kind == "pipeline" and i.id), None)
        if ids or pipeline:
            return _moved(Fit(section_ids=ids, pipeline_id=None if ids else pipeline))
        return _moved(Fit(selection=True))
    if _SELECTION.match(place):
        return _moved(Fit(selection=True))
    name = _PLACE_LEAD.sub("", place, count=1).strip()
    spelled = network.state_named(name)
    if spelled:
        state = next(s for s in states.all_states() if s.name == spelled)
        return _moved(Fit(place=spelled, bounds=state.bounds))
    town = network.town_named(name, sections()) if name else None
    if isinstance(town, places.Place):
        lon, lat = town.point
        bounds = (lon - _TOWN_MARGIN, lat - _TOWN_MARGIN, lon + _TOWN_MARGIN, lat + _TOWN_MARGIN)
        return _moved(Fit(place=f"{town.name}, {places.STATE_NAMES[town.state]}", bounds=bounds))
    if isinstance(town, str) and town.startswith("There are towns called"):
        # In several states: say which, as find_sections does.
        return Statement(kind="clarify", text=town.split(" Ask which")[0] + " Which one?")
    return Statement(kind="refusal", text=LINES["no_place"])


def _moved(fit: Fit) -> Statement:
    view = ViewChange(id=str(uuid4()), told=True, fit=fit)
    where = fit.place or ("the selection" if fit.selection else "what is attached")
    return Statement(kind="view_change", text=f"Moved the map to {where}.", view=view)
