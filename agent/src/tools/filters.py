"""Setting Studio's filters straight from the person's words, with no store read: each
filter one of the catalogue's (`contract/screen-commands.json`), checked by code."""

import re
from typing import Annotated, Any, Literal

from langchain.tools import ToolRuntime
from langchain_core.tools import tool
from pydantic import BaseModel, Field

from src.clients import value_rules
from src.clients.network_words import studio_key
from src.clients.screen_commands import FILTERS
from src.json_types import Json
from src.tools.question import AlsoAsked, QuestionContext
from src.worked_out import network

FilterName = Literal[
    "state",
    "first_shown",
    "line",
    "lacking",
    "proposal_waiting",
    "size",
    "proposed_end",
    "length",
    "company",
]


class FilterArg(BaseModel):
    """One of Studio's filters, with its value."""

    filter: FilterName = Field(
        description="state: a US state. first_shown: the map that first shows them. line: only "
        "those in no line. lacking: no source gives a fact. proposal_waiting: a value proposed, "
        "not decided. size: the network's size fact. proposed_end: an end proposed, not "
        "decided. length: km as drawn, miles turned into km. company: an owner."
    )
    value: str | None = Field(
        default=None,
        description='state: its full name, "Oklahoma". line: "none". lacking: a fact the '
        'message lists for this network. size: with its unit, "20 in" or "66 kV". company: an '
        'owner\'s whole name, "Sample Gas Co.". The others take none.',
    )
    low: float | None = Field(
        default=None,
        description="first_shown: the first year; length: km. Either end can be left out.",
    )
    high: float | None = Field(
        default=None,
        description="first_shown: the last year, the same as low for one map; length: km.",
    )


def for_network(key: str, network_key: str | None) -> bool:
    """Whether the catalogue's filter applies to this network (null: every network)."""
    networks = FILTERS[key]["networks"]
    return networks is None or network_key is None or network_key in networks


def rules_of(settings: list[FilterArg], network_key: str | None) -> network.Rules | str:
    """The filters as the rules find_sections takes, so each goes to Studio as the same
    setting and row; or why one is not a filter Studio has here."""
    fields: dict[str, Any] = {}
    where: list[network.Where] = []
    twice = {s.filter for s in settings if [o.filter for o in settings].count(s.filter) > 1}
    if twice:
        return f"Give {', '.join(sorted(twice))} once. For two values of it, or two facts unknown, use find_sections."
    for s in settings:
        if not for_network(studio_key(s.filter), network_key):
            return f"{s.filter!r} is not one of the filters this network has."
        match s.filter:
            case "state":
                state = network.state_named(s.value or "")
                if state is None:
                    return f"There is no US state called {s.value}. Give its full name."
                fields["state"] = state
            case "first_shown":
                if s.low is None and s.high is None:
                    return "first_shown needs a year in low, high or both."
                if s.low is not None and s.low == s.high:
                    fields["first_shown"] = int(s.low)
                else:
                    fields["first_shown_from"] = None if s.low is None else int(s.low)
                    fields["first_shown_to"] = None if s.high is None else int(s.high)
            case "line":
                if s.value != "none":
                    return 'line takes "none": the sections in no line.'
                fields["in_pipeline"] = False
            case "lacking":
                lackable = network.lackable(network_key)
                if s.value not in lackable:
                    return f"lacking is one of {', '.join(lackable)}."
                fields["lacking"] = s.value
            case "proposal_waiting":
                fields["proposal_waiting"] = True
            case "size":
                sized = value_rules.quantities(network_key)
                if not sized:
                    return "'size' is not one of the filters this network has."
                key = sized[0]
                units = value_rules.RULES[key]["units"] or [""]
                amount = value_rules.spelled(key, s.value or "")
                if re.fullmatch(r"\s*\d+(?:\.\d+)?\s*", amount):
                    amount = f"{amount.strip()} {units[0]}"
                try:
                    read = value_rules.read_typed(key, amount)
                except value_rules.RuleError as error:
                    return f"{value_rules.fact_label(key)} {s.value}: {error}"
                where.append(
                    network.Where(key, "is", num=read["value_num"], unit=read["value_unit"])
                )
            case "proposed_end":
                fields["end"] = "proposed"
            case "length":
                if s.low is None and s.high is None:
                    return "length needs km in low, high or both."
                fields["longer_than_km"] = s.low
                fields["shorter_than_km"] = s.high
            case _:  # company: an owner's whole name, matched by Studio to the names it holds
                if not (s.value or "").strip():
                    return "company takes an owner's whole name."
                where.append(network.Where("owner", "is", text=(s.value or "").strip()))
    return network.Rules(**fields, where=tuple(where))


@tool(
    response_format="content_and_artifact",
    extras={
        "input_examples": [
            {
                "settings": [
                    {"filter": "state", "value": "Oklahoma"},
                    {"filter": "lacking", "value": "owner"},
                ]
            },
            {"settings": [{"filter": "first_shown", "low": 1930, "high": 1940}]},
        ]
    },
)
def set_filters(
    runtime: ToolRuntime[QuestionContext, Any],
    settings: Annotated[
        list[FilterArg],
        Field(description="Every filter to set, each once. Empty clears every filter."),
    ],
    also_asked: AlsoAsked = False,
) -> tuple[str, Json]:
    """Add Studio's own filters to those already on the screen, or clear them all. Nothing is
    read: Studio sets them and counts what shows. The change is the whole answer: call
    it once and write nothing after, unless `also_asked`.
    Use when: the person tells the screen to show only some sections, and every part of what
    they ask is one of these filters; or to clear the filters.
    Not for: a question ("what would I see if"); leaving one line or the unplaced for every
    section (set_table); part of a name ("the gas companies"), sections near a town, or selecting; those
    are find_sections with `then`."""
    if not settings:
        return "Studio clears its filters.", {"screen": {"kind": "clear"}, "also_asked": also_asked}
    rules = rules_of(settings, runtime.context.network)
    if isinstance(rules, str):
        return rules, {}
    given = network.parts(rules)
    artifact: Json = {
        "set_filters": {
            "rule": " and ".join(p.words for p in given),
            "settings": [{"words": p.words, "setting": p.setting} for p in given],
        },
        "also_asked": also_asked,
    }
    return f"Studio sets its filters: {artifact['set_filters']['rule']}.", artifact
