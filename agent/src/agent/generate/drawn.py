"""The widgets under an answer, each drawn by code from what a tool read."""

from typing import cast

from src.answer import prose
from src.answer.render import Read, feature_name
from src.answer.schemas import Draft, Statement
from src.answer.widgets import WidgetSpec
from src.clients.store_client import object_in, objects_in
from src.flows import next_steps, read_flow
from src.flows.cite_networks import cite_network
from src.json_types import Json
from src.worked_out import fact_history, section_card


def _texts(value: object) -> list[str]:
    """The text items of a list an artifact holds; nothing when it holds none."""
    return (
        [v for v in cast(list[object], value) if isinstance(v, str)]
        if isinstance(value, list)
        else []
    )


def widgets_named(draft: Draft | None, artifacts: list[Json]) -> list[Statement]:
    """Every widget this turn's tools built, drawn by code from its tool's artifact, so
    the model never writes one (KTD2). The ones the draft names (W1) come first, in the
    order named; the rest follow in the order the tools ran. The model naming a handle
    only orders it: a gap table or a count it left unnamed is still drawn (the owner,
    2026-12-14: "Which sections have no owner?" came back as text alone). A handle
    named twice, or the same widget built twice, is drawn once; a handle no tool built
    draws nothing. A set `show` drew again is drawn only as `show` drew it."""
    replaced = {h for a in artifacts for h in _texts(a.get("replaces"))}
    drawn: dict[str, Json] = {
        h: w for a in artifacts for h, w in object_in(a, "widgets").items() if h not in replaced
    }
    named = [
        ref.id.strip().upper()
        for statement in (draft.statements if draft is not None else [])
        for ref in statement.refs
        if ref.type == "worked_out"
    ]
    out: list[Statement] = []
    shown: set[str] = set()
    for handle in dict.fromkeys([*named, *drawn]):
        if handle in drawn:
            spec = WidgetSpec.model_validate(drawn[handle])
            # The same count asked again has a new handle but the same widget id (its
            # content's hash): drawn once, where it first comes.
            if spec.id not in shown:
                shown.add(spec.id)
                out.append(Statement(kind="widget", text=spec.title, widget=spec))
    return out


def titled(drawn: list[Statement], artifacts: list[Json], read: Read) -> list[Statement]:
    """A widget the model designed keeps its title only when the title passes the check
    the model's prose passes (every number and name read this turn); otherwise code's
    own title stands, and nothing unchecked reaches the screen (plan 2026-12-15-001)."""
    own: dict[str, str] = {i: t for a in artifacts for i, t in object_in(a, "titles").items()}
    out: list[Statement] = []
    for statement in drawn:
        spec = statement.widget
        if spec is not None and spec.id in own and prose.problems(spec.title, read):
            spec = spec.model_copy(update={"title": own[spec.id]})
            statement = statement.model_copy(update={"widget": spec, "text": spec.title})
        out.append(statement)
    return out


def widget_of_the_set(kind: str, made: Json) -> list[Statement]:
    """What comes under a change the person told Studio to make. A filter: nothing, its
    own widget is the answer. A selection: only the widget of the search that found the
    set (a gap's table: the set made, and what is in it), never the counts and searches
    the model ran on its way (the owner, 2026-12-14: a filter came with two tables and
    two count charts)."""
    if kind == "filter":
        return []
    return widgets_named(None, [made])


# Sections whose card is drawn under one answer; more are answered in words.
CARDS = 3


def asks_whole(draft: Draft) -> bool:
    return any(s.kind == "answer" and s.card for s in draft.statements)


def will_draw(draft: Draft, words: str, network: str | None, artifacts: list[Json]) -> bool:
    made = [a for a in artifacts if not a.get("then")]
    return (
        asks_whole(draft)
        or any(object_in(a, "widgets") for a in made)
        or bool(fact_histories(words, network, artifacts))
    )


def listed_in(drawn: list[Statement]) -> set[str]:
    """The sections a table under the answer lists already."""
    return {
        section
        for s in drawn
        if s.widget and any(b.kind == "table" for b in s.widget.blocks)
        for members in s.widget.sets.values()
        for section in members
    }


def not_drawn_already(drawn: list[Statement], histories: list[Statement]) -> list[Statement]:
    """What the model drew, without a timeline code draws of the same fact."""
    ours = [(s.widget.title, s.widget.blocks) for s in histories if s.widget]
    return [s for s in drawn if not (s.widget and (s.widget.title, s.widget.blocks) in ours)]


def whole_set(artifacts: list[Json]) -> tuple[list[str], str] | None:
    for artifact in reversed(artifacts):
        if members := _texts(artifact.get("members")):
            line = objects_in(artifact, "context_features")[0]
            return members, f"the sections of {feature_name(line)}"
        if together := _texts(artifact.get("together")):
            return together, "these sections"
    return None


def section_cards(
    draft: Draft,
    network: str | None,
    artifacts: list[Json],
    attached: list[str],
    table: WidgetSpec | None = None,
    listed: frozenset[str] = frozenset(),
    *,
    can_search: bool,
) -> tuple[list[Statement], Json]:
    """The card of each section read for this question (Figma `122:140`), when the model
    says the person asks about it as a whole (the draft's `card`). What is attached is
    read whatever is asked, so a section the model read beside it is the one asked about
    ("the nearest section to this one"), and only that one has a card. Each
    card whose facts leave one Unknown that cite looks for offers "Search for" it, a next
    step kept by id like any other: a press brings the search card and spends nothing. None
    does when no search can start."""
    if not asks_whole(draft):
        return [], {}
    entry = cite_network(network) if can_search else None
    searchable = entry.facts if entry is not None else ()
    cards: dict[str, Json] = {
        section: card for a in artifacts for section, card in object_in(a, "cards").items()
    }
    if table is not None and not any(section not in attached for section in cards):
        return [Statement(kind="widget", text=table.title, widget=table)], {}
    beside = {section: card for section, card in cards.items() if section not in attached}
    shown = beside or {section: card for section, card in cards.items() if section not in listed}
    out: list[Statement] = []
    kept: Json = {}
    for section, card in list(shown.items())[:CARDS]:
        widget = WidgetSpec.model_validate(card["widget"])
        key = next((k for k in card["unknown"] if k in searchable), None)
        if key is not None:
            way = next_steps.search_way(section, key)
            widget = section_card.with_search(widget, key, way.id)
            kept[way.id] = next_steps.kept_way(way)
        out.append(Statement(kind="widget", text=widget.title, widget=widget))
    return out, kept


def fact_histories(words: str, network: str | None, artifacts: list[Json]) -> list[Statement]:
    """Who changed one fact of each section read for this question (Figma `128:429`), when
    the person asks it ("who set the owner?"); none for a question about what holds now.
    A section whose fact was never claimed has none: the answer says so in words."""
    key = read_flow.asks_history(words, network)
    if key is None:
        return []
    read: dict[str, list[Json]] = {}
    for artifact in artifacts:
        features = objects_in(artifact, "features")
        if features and features[0].get("kind") == "section":
            read.setdefault(str(features[0]["id"]), features)
    out: list[Statement] = []
    for features in list(read.values())[:CARDS]:
        widget = fact_history.fact_history(features, key)
        if widget is not None:
            out.append(Statement(kind="widget", text=widget.title, widget=widget))
    return out
