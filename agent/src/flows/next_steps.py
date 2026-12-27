"""A next step (Figma section 34): every line of an answer that leaves a fact Unknown, and
every lead naming a pipeline a section may belong to, ends with what can be done next.

Code chooses the buttons and writes their words; no model. A press spends and writes
nothing: search and add bring the card that acts (the Agent answers the action way),
show and set are Studio's own (select the section; open its edit window).
"""

import re
import uuid
from typing import Any, Literal

from src.answer.render import Read, as_it, feature_name, short_id
from src.answer.schemas import Answer, NextStep, Ref, Statement
from src.flows.cite_flow import offer_line
from src.flows.cite_networks import cite_network
from src.json_types import Json


def _subject(statement: Statement, read: Read) -> str | None:
    """The one section a line is about, by its refs; None for a pipeline or several."""
    ids = [r.id for r in statement.refs if r.type == "feature" and r.id in read.features]
    sections = [i for i in ids if read.features[i].get("kind") == "section"]
    return sections[0] if len(sections) == 1 else None


def _for_unknown(statement: Statement, read: Read, can_search: bool) -> list[NextStep]:
    attribute = statement.attribute
    section_id = _subject(statement, read)
    if not attribute or section_id is None:
        return []
    entry = cite_network(read.features[section_id].get("network"))
    if can_search and entry is not None and attribute in entry.facts:
        kind, label = "search", offer_line([attribute])
    else:
        kind, label = "set", f"Set the {attribute.replace('_', ' ')}"
    return [_way(kind, label, section_id, attribute=attribute)]


def _lead_block(section_id: str, lead_text: str, rests_on: list[str], read: Read):
    """A pipeline lead as Figma section 34 draws it, apart from the answer's words: the
    line ("May be part of North line. A lead, not a fact."), why in grey, then Add and
    Show. None when it names no one pipeline: then it stays as it was said."""
    features = [read.features[i] for i in rests_on if i in read.features]
    lines = [f for f in features if f.get("kind") == "line"]
    if len(lines) != 1:
        return None
    name = feature_name(lines[0])
    # Code's words (leads.py, rule 8): "<it> may be part of <line>: <why>. <caveat>".
    why = as_it(lead_text, read).partition(": ")[2] or ""
    why = re.sub(r"\b(and|,) is in it\b", rf"\1 is in {name}", why)
    why = why.replace("; a person decides", "; you decide").strip().rstrip(".")
    why = f"{why}." if why else ""
    return Statement(
        kind="lead",
        rule="pipeline_candidate",
        text=f"May be part of {name}. A lead, not a fact.",
        note=(why[:1].upper() + why[1:]) or None,
        refs=[Ref(type="feature", id=f["id"], label=feature_name(f)) for f in features],
        way=_pipeline_ways(section_id, rests_on, read),
    )


def _pipeline_ways(section_id: str, rests_on: list[str], read: Read) -> list[NextStep]:
    """Add to the one pipeline a lead names, and Show the first other section it rests on."""
    features = [read.features[i] for i in rests_on if i in read.features]
    lines = [f for f in features if f.get("kind") == "line"]
    others = [f for f in features if f.get("kind") == "section" and f["id"] != section_id]
    ways: list[NextStep] = []
    if len(lines) == 1:
        line = lines[0]
        ways.append(_way("add", f"Add to {feature_name(line)}", section_id, pipeline_id=line["id"]))
    if others:
        ways.append(_way("show", f"Show {feature_name(others[0])}", others[0]["id"]))
    return ways


def search_way(section_id: str, attribute: str) -> NextStep:
    """A next step that asks for the search card for one fact of one section: a press
    spends nothing, the card's own Search does."""
    return _way("search", offer_line([attribute]), section_id, attribute=attribute)


def kept_way(way: NextStep) -> Json:
    """What the thread keeps of a next step the Agent answers, by its id."""
    return way.model_dump(exclude={"id", "label"})


def _way(
    kind: Literal["search", "add", "show", "set"], label: str, section_id: str, **more: Any
) -> NextStep:
    return NextStep(id=str(uuid.uuid4()), kind=kind, label=label, section_id=section_id, **more)


def add_ways(answer: Answer, read: Read, *, can_search: bool) -> tuple[Answer, dict[str, Json]]:
    """The answer with its next steps, and what the thread keeps of the ones the Agent
    answers (search, add), by id, so a press can only do what was offered. With no search
    to start, an Unknown fact is offered to be set by hand."""
    kept: dict[str, Json] = {}
    section_id = read.only_subject()
    if section_id is not None and read.features[section_id].get("kind") != "section":
        section_id = None
    statements: list[Statement] = []
    for statement in answer.statements:
        if statement.kind == "unknown":
            statement.way = _for_unknown(statement, read, can_search)
        elif statement.kind == "lead" and statement.rule == "pipeline_candidate" and section_id:
            ids = [r.id for r in statement.refs]
            block = _lead_block(section_id, statement.text, ids, read)
            if block is None:
                statement.way = _pipeline_ways(section_id, ids, read)
            else:
                statement = block
        statements.append(statement)
    answer.statements = statements
    if section_id:
        _from_leads_told_in_words(answer, read, section_id)
    for statement in answer.statements:
        for way in statement.way:
            if way.kind in ("search", "add"):
                kept[way.id] = kept_way(way)
    return answer, kept


# Lines a lead in the model's words may stand in: not a fixed line, an Unknown or a lead.
_TOLD_IN = ("answer", "fact", "worked_out")


def _from_leads_told_in_words(answer: Answer, read: Read, section_id: str) -> None:
    """A pipeline lead the model told in its own words, not as a lead, still gets its
    block, under the first line that names the pipeline, from what code found. The
    model's words are its own; the lead and what can be done next are code's."""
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
        names = (feature_name(lines[0]), short_id(lines[0]["id"]))
        for n, statement in enumerate(answer.statements):
            if statement.kind in _TOLD_IN and any(name in statement.text for name in names):
                block = _lead_block(section_id, item["text"], item["rests_on"], read)
                if block is None:
                    break
                answer.statements.insert(n + 1, block)
                offered.add(lines[0]["id"])
                break
