"""A way on (Figma section 34): every line of an answer that leaves a fact Unknown, and
every lead naming a pipeline a section may belong to, ends with what can be done next.

Code chooses the buttons and writes their words; no model. A press spends and writes
nothing: search and add bring the card that acts (the Agent answers the action way),
show and set are Studio's own (select the section; open its edit window).
"""

import uuid
from typing import Any

from src.answer.render import Read, feature_name, short_id
from src.answer.schemas import Answer, Statement, WayOn
from src.flows.cite_flow import offer_line
from src.flows.cite_networks import cite_network


def _subject(statement: Statement, read: Read) -> str | None:
    """The one section a line is about, by its refs; None for a pipeline or several."""
    ids = [r.id for r in statement.refs if r.type == "feature" and r.id in read.features]
    sections = [i for i in ids if read.features[i].get("kind") == "section"]
    return sections[0] if len(sections) == 1 else None


def _for_unknown(statement: Statement, read: Read) -> list[WayOn]:
    attribute = statement.attribute
    section_id = _subject(statement, read)
    if not attribute or section_id is None:
        return []
    entry = cite_network(read.features[section_id].get("network"))
    if entry is not None and attribute in entry.facts:
        kind, label = "search", offer_line([attribute])
    else:
        kind, label = "set", f"Set the {attribute.replace('_', ' ')}"
    return [_way(kind, label, section_id, attribute=attribute)]


def _for_pipeline_lead(statement: Statement, read: Read) -> list[WayOn]:
    section_id = read.only_subject()
    if section_id is None or read.features[section_id].get("kind") != "section":
        return []
    return _pipeline_ways(section_id, [r.id for r in statement.refs], read)


def _pipeline_ways(section_id: str, rests_on: list[str], read: Read) -> list[WayOn]:
    """Add to the one pipeline a lead names, and Show the first other section it rests on."""
    features = [read.features[i] for i in rests_on if i in read.features]
    lines = [f for f in features if f.get("kind") == "line"]
    others = [f for f in features if f.get("kind") == "section" and f["id"] != section_id]
    ways = []
    if len(lines) == 1:
        line = lines[0]
        ways.append(_way("add", f"Add to {feature_name(line)}", section_id, pipeline_id=line["id"]))
    if others:
        ways.append(_way("show", f"Show {feature_name(others[0])}", others[0]["id"]))
    return ways


def _way(kind: str, label: str, section_id: str, **more: Any) -> WayOn:
    return WayOn(id=str(uuid.uuid4()), kind=kind, label=label, section_id=section_id, **more)


def add_ways(answer: Answer, read: Read) -> tuple[Answer, dict[str, dict[str, Any]]]:
    """The answer with its ways on, and what the thread keeps of the ones the Agent
    answers (search, add), by id, so a press can only do what was offered."""
    kept: dict[str, dict[str, Any]] = {}
    for statement in answer.statements:
        if statement.kind == "unknown":
            statement.way = _for_unknown(statement, read)
        elif statement.kind == "lead" and statement.rule == "pipeline_candidate":
            statement.way = _for_pipeline_lead(statement, read)
    _from_leads_told_in_words(answer, read)
    for statement in answer.statements:
        for way in statement.way:
            if way.kind in ("search", "add"):
                kept[way.id] = way.model_dump(exclude={"id", "label"})
    return answer, kept


# Lines a lead in the model's words may stand in: not a fixed line, an Unknown or a lead.
_TOLD_IN = ("answer", "fact", "worked_out")


def _from_leads_told_in_words(answer: Answer, read: Read) -> None:
    """A pipeline lead the model told in its own words, not as a lead, still ends with
    its way on: on the first line that names the pipeline, from what code found. The
    model's words are its own; what can be done next is code's."""
    section_id = read.only_subject()
    if section_id is None or read.features[section_id].get("kind") != "section":
        return
    offered = {w.pipeline_id for s in answer.statements for w in s.way if w.kind == "add"}
    for item in read.leads.values():
        if item["rule"] != "pipeline_candidate" or item["rests_on"][0] != section_id:
            continue
        # The pipeline it names is the one line it rests on (leads.py, rule 8).
        lines = [
            read.features[i]
            for i in item["rests_on"]
            if read.features.get(i, {}).get("kind") == "line"
        ]
        if len(lines) != 1 or lines[0]["id"] in offered:
            continue
        line = lines[0]
        names = (feature_name(line), short_id(line["id"]))
        for statement in answer.statements:
            if (
                statement.kind in _TOLD_IN
                and not statement.way
                and any(n in statement.text for n in names)
            ):
                statement.way = _pipeline_ways(section_id, item["rests_on"], read)
                offered.add(line["id"])
                break
