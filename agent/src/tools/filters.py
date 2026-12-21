"""Setting Studio's filters straight from the person's words, with no store read: each
filter one of the catalogue's (`contract/screen-commands.json`), checked by code."""

import re
from typing import Any

from langchain.tools import ToolRuntime
from langchain_core.tools import tool
from pydantic import BaseModel, Field

from src.clients import value_rules
from src.clients.screen_commands import FILTERS
from src.json_types import Json
from src.tools.question import QuestionContext
from src.worked_out import network


class FilterArg(BaseModel):
    """One of Studio's filters, with its value."""

    filter: str = Field(description="The filter's name, one of those listed.")
    value: str | None = Field(default=None, description="Its value, where it takes one.")
    low: float | None = Field(default=None, description="first_shown, length: the lower end.")
    high: float | None = Field(default=None, description="first_shown, length: the upper end.")


def for_network(key: str, network_key: str | None) -> bool:
    """Whether the catalogue's filter applies to this network (null: every network)."""
    networks = FILTERS[key]["networks"]
    return networks is None or network_key is None or network_key in networks


def rules_of(settings: list[FilterArg], network_key: str | None) -> network.Rules | str:
    """The filters as the rules find_sections takes, so each goes to Studio as the same
    setting and row; or why one is not a filter Studio has here."""
    fields: dict[str, Any] = {}
    where: list[network.Where] = []
    for s in settings:
        if s.filter not in FILTERS or not for_network(s.filter, network_key):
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
            case "pipeline":
                if s.value != "none":
                    return 'pipeline takes "none": the sections in no pipeline.'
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


@tool(response_format="content_and_artifact")
def set_filters(
    runtime: ToolRuntime[QuestionContext, Any], settings: list[FilterArg]
) -> tuple[str, Json]:
    """Set Studio's own filters, when the person tells the screen to show only some
    sections and every part of what they ask is one of these filters. Nothing is read:
    Studio sets the filters and counts what shows. `settings`, each one filter: `state`
    (value: a US state's full name, "Oklahoma"); `first_shown` (low and high: years of
    the map that first shows them, either alone; the same year in both for one map);
    `pipeline` (value "none": the sections in no pipeline); `lacking` (value: a fact no
    source gives, one the message lists for this network); `proposal_waiting` (no value: a
    value proposed and not decided); `size` (value: the network's size fact with its unit,
    "20 in");
    `proposed_end` (no value: an end proposed and not decided); `length` (low and high:
    km as drawn, either alone); `company` (value: an owner's whole name as the person
    gives it, "Sample Gas Co."). Anything else, or part of a name ("the gas companies"),
    or near a town, is find_sections with then "filter". The filters set are the whole
    answer: call it once."""
    rules = rules_of(settings, runtime.context.network)
    if isinstance(rules, str):
        return rules, {}
    given = network.parts(rules)
    artifact: Json = {
        "set_filters": {
            "rule": " and ".join(p.words for p in given),
            "settings": [{"words": p.words, "setting": p.setting} for p in given],
        }
    }
    return f"Studio sets its filters: {artifact['set_filters']['rule']}.", artifact
