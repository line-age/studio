"""What the person sees: the change they told the screen to make, or the checked answer with
its widgets and buttons."""

from src.agent.generate.check import Checked
from src.agent.generate.drawn import (
    fact_histories,
    section_cards,
    titled,
    widget_of_the_set,
    widgets_named,
)
from src.agent.generate.screen import screen_change
from src.agent.generate.turn import Ran, Turn
from src.agent.nodes.cite import with_search
from src.agent.question import to_read
from src.answer.grounding import ASKED, FIXED
from src.answer.render import feature_name, say_once
from src.answer.schemas import Answer, Ref, Statement
from src.answer.tracer import name_tracers
from src.clients.store_client import object_in
from src.flows import next_steps, view_flow
from src.json_types import Json


def told_the_screen(turn: Turn, ran: Ran) -> Json | None:
    """The reply when the person told the screen to change: the change is the whole answer,
    and the loop ended at it (told_ends_the_loop). None for a question."""
    changes = _named_changes(turn, ran.artifacts)
    told = view_flow.told_by(turn.artifacts)
    if told is not None:
        # Told to (the model read it from the words, as find_sections' `then`), and a rule
        # found the set: Studio words the change. No sentence was written.
        told_to, made = told
        found = view_flow.told_change(object_in(made, "found"), told_to)
        changes = [found, *widget_of_the_set(told_to.kind, made), *changes]
    if not changes:
        return None
    turn.steps.reads(ran.artifacts, set())
    return turn.end(Answer(statements=changes))


def _named_changes(turn: Turn, artifacts: list[Json]) -> list[Statement]:
    """Every change the model named with a tool that reads nothing, in the order named."""
    changes: list[Statement] = []
    for artifact in artifacts:
        filtered = view_flow.filters_set(artifact)
        if filtered is not None:
            changes.append(filtered)
        named = view_flow.screen_told(artifact)
        if named is not None:
            changes += screen_change(turn.deps, turn.question, named).statements
    return list({(s.kind, s.text): s for s in changes}.values())


def build_reply(turn: Turn, checked: Checked) -> Json:
    """The reply made of a checked draft."""
    question, read = turn.question, checked.read
    # Checked: now, and only now, a tracer's name goes in (never to the model).
    rendered = name_tracers(checked.rendered, turn.deps.store)
    if turn.carried and any(st.refs for st in rendered.statements):
        # The answer rests on what was carried: say which things.
        rendered.carried = [
            Ref(type="feature", id=fid, label=feature_name(read.features[fid]))
            for fid in dict.fromkeys(turn.attached)
            if fid in read.features
        ]
    if turn.deps.cite is not None and any(
        st.kind == "citation_request" for st in rendered.statements
    ):
        return with_search(turn, checked.draft, rendered, read)
    rendered = say_once(rendered)
    if any(st.kind in (*FIXED, *ASKED) for st in rendered.statements):
        return turn.end(rendered)
    # What can be done next, as buttons; nothing spends until one is pressed.
    rendered, ways = next_steps.add_ways(rendered, read)
    drawn = titled(widgets_named(checked.draft, turn.artifacts), turn.artifacts, read)
    cards, card_ways = section_cards(question.words, question.network, turn.artifacts)
    ways = {**ways, **card_ways}
    histories = fact_histories(question.words, question.network, turn.artifacts)
    rendered.statements += cards + histories + drawn
    # A widget with its own Select takes the set: no second button for it.
    selects = any(w.widget and w.widget.sets for w in drawn)
    found = view_flow.latest_found(turn.artifacts)
    if (
        found is not None
        and not selects
        and (change := view_flow.offered_change(found, to_read(question)))
    ):
        # Asked: the same set as a button. Nothing moves until it is pressed.
        rendered.statements.append(change)
    out = turn.end(rendered)
    if ways:
        cite_state = turn.cite_state
        out["cite"] = {**cite_state, "ways": {**object_in(cite_state, "ways"), **ways}}
    return out
