"""What the person sees: the change they told the screen to make, or the checked answer with
its widgets and buttons."""

from collections import Counter

from langchain_core.messages import AIMessage, BaseMessage, ToolMessage

from src.agent.flags import flag
from src.agent.generate.check import Checked
from src.agent.generate.drawn import (
    asks_whole,
    fact_histories,
    listed_in,
    not_drawn_already,
    section_cards,
    titled,
    whole_set,
    widget_of_the_set,
    widgets_named,
)
from src.agent.generate.screen import screen_change
from src.agent.generate.turn import Ran, Turn
from src.agent.nodes.cite import with_search
from src.agent.question import to_read
from src.answer.grounding import ASKED, FIXED
from src.answer.lines import add_lines
from src.answer.render import FIXED_LINES, feature_name, say_once
from src.answer.schemas import Answer, Ref, Statement
from src.answer.tracer import name_tracers
from src.clients.store_client import object_in, objects_in
from src.flows import cite_flow, next_steps, view_flow
from src.json_types import Json
from src.middleware.limits import also_asked
from src.tools.show import table_of

CHANGES = ("set_style", "set_table", "move_map", "set_filters")
NOT_ALL_MADE = Statement(kind="refusal", text=FIXED_LINES["not_all_made"])


def told_the_screen(turn: Turn, ran: Ran) -> Json | None:
    """The reply when the person told the screen to change: the change is the whole answer,
    and the loop ended at it (told_ends_the_loop). None for a question, or when the message
    asks one too (`with_changes`)."""
    if also_asked(turn.ran):
        return None
    changes, dropped = _changes(turn, ran.artifacts)
    if not changes:
        return None
    if dropped or ran.draft is not None:
        # The loop ends at the last change, so a draft means a call was still refused.
        changes.append(NOT_ALL_MADE)
    turn.steps.reads(ran.artifacts, set())
    return turn.end(Answer(statements=changes))


def with_changes(turn: Turn, reply: Json) -> Json:
    """The reply to a question under the changes the same message told the screen to make."""
    if not also_asked(turn.ran):
        return reply
    changes, dropped = _changes(turn, turn.artifacts)
    if dropped or _change_refused(turn.ran):
        changes.append(NOT_ALL_MADE)
    said = Answer.model_validate(reply["answer"])
    drawn = {s.widget.id for s in changes if s.widget}
    said.statements = [
        *changes,
        *(s for s in said.statements if not (s.widget and s.widget.id in drawn)),
    ]
    return {**reply, **turn.end(said)}


def _changes(turn: Turn, artifacts: list[Json]) -> tuple[list[Statement], bool]:
    """Each change made, once, and whether a colouring was dropped: the map keeps the last."""
    made = [s for artifact in artifacts for s in _change_of(turn, artifact)]
    once = {s.model_dump_json(exclude={"view": {"id"}}): s for s in reversed(made)}
    changes = list(reversed(once.values()))
    replaced = [s for s in changes if s.view and (s.view.colour_by or s.view.colour_set)][:-1]
    return [s for s in changes if s not in replaced], bool(replaced)


# A filter one of these refuses may be made by the other.
_FILTERS = ("set_filters", "find_sections")


def _change_refused(ran: list[BaseMessage]) -> bool:
    """Whether a change the model named was refused and never put right by a later call."""
    results = {m.tool_call_id: m for m in ran if isinstance(m, ToolMessage)}
    refused: Counter[str] = Counter()
    for message in ran:
        if not isinstance(message, AIMessage):
            continue
        calls = [c for c in message.tool_calls if c["name"] in CHANGES or c["args"].get("then")]
        kinds = [("filter" if c["name"] in _FILTERS else c["name"], c["id"]) for c in calls]
        made = Counter(k for k, i in kinds if i in results and results[i].artifact)
        refused = (refused - made) + Counter(
            k for k, i in kinds if i not in results or not results[i].artifact
        )
    return refused.total() > 0


def _change_of(turn: Turn, artifact: Json) -> list[Statement]:
    """The change one call named, and what is drawn under it; none for a read."""
    told_to = view_flow.told_by(artifact)
    if told_to is not None:
        # A rule found the set: Studio words the change.
        change = view_flow.told_change(object_in(artifact, "found"), told_to)
        return [change, *widget_of_the_set(told_to.kind, artifact)]
    filtered = view_flow.filters_set(artifact)
    if filtered is not None:
        return [filtered]
    named = view_flow.screen_told(artifact)
    return screen_change(turn.deps, turn.question, named).statements if named else []


def build_reply(turn: Turn, checked: Checked) -> Json:
    """The reply made of a checked draft."""
    question, read = turn.question, checked.read
    # What a change told to the screen found is that change's, not the answer's.
    artifacts = [a for a in turn.artifacts if not a.get("then")]
    # Checked: now, and only now, a tracer's name goes in (never to the model).
    rendered = name_tracers(checked.rendered, turn.deps.store)
    if turn.carried and any(st.refs for st in rendered.statements):
        # The answer rests on what was carried: say which things.
        rendered.carried = [
            Ref(type="feature", id=fid, label=feature_name(read.features[fid]))
            for fid in dict.fromkeys(turn.attached)
            if fid in read.features
        ]
    can_search = turn.deps.cite is not None
    if any(st.kind == "citation_request" for st in rendered.statements):
        if can_search:
            return with_search(turn, checked.draft, rendered, read)
        if turn.deps.no_search == "not_connected":
            rendered.statements = _not_connected(rendered.statements)
    rendered = say_once(rendered)
    if any(st.kind in (*FIXED, *ASKED) for st in rendered.statements):
        return turn.end(rendered)
    # What can be done next, as buttons; nothing spends until one is pressed.
    rendered, ways = next_steps.add_ways(rendered, read, can_search=can_search)
    unclear = add_lines(rendered, read)
    histories = fact_histories(question.words, question.network, turn.artifacts)
    drawn = not_drawn_already(
        titled(widgets_named(checked.draft, artifacts), artifacts, read), histories
    )
    whole = whole_set(turn.artifacts) if asks_whole(checked.draft) and not drawn else None
    table = table_of(turn.context, *whole) if whole else None
    cards, card_ways = section_cards(
        checked.draft,
        question.network,
        turn.artifacts,
        turn.attached,
        table,
        frozenset(listed_in(drawn)),
        can_search=can_search,
    )
    ways = {**ways, **card_ways}
    rendered.statements += cards + histories + drawn
    # A widget with its own Select takes the set: no second button for it.
    selects = any(w.widget and w.widget.sets for w in drawn)
    found = view_flow.latest_found(artifacts)
    if (
        found is not None
        and not selects
        and (change := view_flow.offered_change(found, to_read(question)))
    ):
        # Asked: the same set as a button. Nothing moves until it is pressed.
        rendered.statements.append(change)
    out = turn.end(rendered)
    if unclear:
        out["flags"] = [*objects_in(turn.state, "flags"), flag("source", "unclear", count=unclear)]
    if ways:
        cite_state = turn.cite_state
        out["cite"] = {**cite_state, "ways": {**object_in(cite_state, "ways"), **ways}}
    return out


def _not_connected(statements: list[Statement]) -> list[Statement]:
    """Each request to search becomes one line: there are no journals to search."""
    first = next(st for st in statements if st.kind == "citation_request")
    line = Statement(
        kind="citation_request",
        text=cite_flow.CITE_LINES["not_connected"],
        refs=first.refs,
    )
    return [
        line if st is first else st
        for st in statements
        if st is first or st.kind != "citation_request"
    ]
