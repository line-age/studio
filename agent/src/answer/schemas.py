"""The contract: the question Studio sends, the draft the model writes, the answer
Studio renders. `contract/` holds the same shapes as JSON Schema with examples, checked
on both sides so the service and Studio cannot drift apart.
"""

from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, WithJsonSchema, field_validator

from src.answer.finding_facts import FindingFact
from src.answer.widgets import WidgetSpec
from src.clients.screen_commands import FilterKey
from src.clients.value_rules import RULES
from src.config import CITE_PAGE_READS

CONTRACT_VERSION = 5

StatementKind = Literal[
    # The answer in the model's own words; every value in it was read this turn
    # (prose.py checks). What most answers are made of.
    "answer",
    "fact",
    "unknown",
    "set",
    "reading",
    "help",
    "clarify",
    "refusal",
    "greeting",
    "failure",
    # A request for new citations: what store's POST /citation-requests would be sent.
    # Version 1 only shows it; sending it (with the person's go-ahead) is step 2.
    "citation_request",
    # Worked out by code from what store holds (geometry, editions), never a claim. Its
    # text names what it was worked out from; refs are the features it rests on.
    "worked_out",
    # Found by code by a fixed rule over the section pack: somewhere to look, never a
    # claim and never written to store. Its text says "Not in store" and its rule.
    "lead",
    # What cite found in a journal for one section, not in store: code's sentence, and
    # the passage in `finding`. Written to store only by the person's Propose.
    "finding",
    # What cite searched for one attribute and did not find: journal, dates, issues read.
    "searched",
    # One step of a search, run or not (corpus, the web, pages refused, values turned
    # down): Studio shows these inside the search card, folded, never as a notice.
    "search_step",
    # A search needs place names from the person first; the request is kept until then.
    "ask_places",
    # A finding the person proposed is in store now, as a candidate claim; or a pipeline
    # the person proposed is, as a new line with proposed part_of links.
    "proposed",
    # The person asked to make the attached sections one pipeline: code's offer, shown
    # as a Confirmation. Nothing is written until the person presses it (propose_pipeline).
    "pipeline_offer",
    # The Edit form filled in from the person's own words, for them to check and save.
    # Nothing is written: Studio opens the form and the person saves it.
    "edit_offer",
    # Something the Agent cannot do yet, said as one fixed line for its topic (B31).
    "not_implemented",
    # A change the person asked for in words, read by code (change_flow.py): Studio shows
    # it as a card and makes it as the person on Approve. The Agent writes nothing.
    "change_offer",
    # A search the guard let through, offered before anything runs: only the person's
    # Search (the action search) starts cite, which costs money and minutes.
    "search_offer",
    # What came of a card, as the person's action reported it: code's line.
    "changed",
    # Who traced one section: code's sentence, the name read from store after the answer
    # is checked (`src/answer/tracer.py`). The model only picks it; it never sees a name.
    "traced",
    # What the person asked earlier in this chat, in their words, oldest first (R16).
    "asked_before",
    # An earlier question asked again: code's line, then the answer read now (R16).
    "asked_again",
    # A change to what the screen shows (the selection, where the map is), never to the
    # data: code's, from a set a rule found (view_flow.py). Studio makes it as a click
    # would, at once when the person told it to, on a button when they asked.
    "view_change",
    # What a tool found, drawn as a widget (version 5): code builds it from the tool's
    # artifact (`widgets.py`); the model only names the artifact's handle.
    "widget",
]
# Kinds whose text is written by code, never by the model, and which carry no reference.
FIXED_KINDS: frozenset[str] = frozenset(
    {"refusal", "greeting", "failure", "not_implemented", "help", "changed"}
)


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


# The question -----------------------------------------------------------------------------


class Where(_Strict):
    sectionId: str | None = None
    pipelineId: str | None = None
    attribute: str | None = None


class QuestionItem(_Strict):
    """One attached thing: its kind and store id, or where it is when it has no id."""

    kind: Literal["pipeline", "section", "claim", "citation", "link"]
    id: str | None = None
    on: Where | None = None


# undone: a change to the view, put back by the person.
OutcomeState = Literal["done", "declined", "failed", "out_of_date", "dismissed", "undone"]


class SearchChange(_Strict):
    """What the person changed on a waiting search card before pressing Search. Only what
    changed is sent; code checks it before anything runs (`cite_flow.changed`)."""

    # Store keys, each one the offer said could be searched for.
    attributes: list[str] | None = Field(default=None, max_length=20)
    # [from, to]; empty: no years, taken off the card.
    years: list[int] | None = Field(default=None, max_length=2)
    places: list[Annotated[str, Field(max_length=80)]] | None = Field(default=None, max_length=20)


class Action(_Strict):
    """A button the person pressed, not words: code acts on it, no model reads it.

    propose: write a finding to store as a candidate claim, on its section or, by
    `target`, on the pipeline that section is confirmed part of.
    search: start the search a search_offer in this thread offered, by its id.
    outcome: what came of a card (a change offer, a search offer, a finding, a change
    to the view), by its id or handle: recorded in the thread, so every reader sees the card's state. Nothing is
    written to store; a change was made by Studio, as the person, before this is sent.
    fresh_start: drop the conversation's messages, keep what cite found.
    way: a next step under an answer (Figma section 34), by its id: the Agent answers with
    the card that acts, a search card or a change card. Nothing is spent or written. Or,
    with no id, a section's fact to search for (`section_id`, `attribute`): the search
    card for it, as a next step to search would bring."""

    kind: Literal["propose", "search", "outcome", "fresh_start", "way"]
    # For propose: the finding's handle in this thread (F1).
    finding: str | None = None
    # For propose: the feature to write it to, the finding's section (the default) or
    # the pipeline that section is confirmed part of. An owner belongs to the pipeline.
    target: str | None = None
    # For search and outcome: the offer's id (or, for outcome, a finding's handle). For
    # way: the next step's id.
    offer: str | None = None
    # For outcome: what came of it, and Studio's words for why when it failed.
    state: OutcomeState | None = None
    detail: str | None = None
    # For way with no offer: a fact of a section to search for, pressed in Details on
    # an Unknown fact. The answer is the search card, as for a next step.
    section_id: str | None = None
    attribute: str | None = None
    # For search: what the person changed on the card before pressing Search.
    change: SearchChange | None = None


# Store's networks (`lineage_model.shapes.Network`). A question is read in one of them.
NETWORKS = ("gas", "oil", "refined", "electric", "road", "water")


class MapView(_Strict):
    """Where the map is, when the question went with it (Figma `122:291`): the place
    Mapbox names at its centre and how wide it is, so "here" has a meaning. Sent only
    while its chip is on the question."""

    # The town or city at the map's centre, by Mapbox's geocoder; None when none. Capped:
    # it is the geocoder's text, and it reaches the model's prompt.
    place: str | None = Field(default=None, max_length=80)
    # How wide the map shows, in km, rounded.
    across_km: int = Field(ge=1)
    # West, south, east, north, in degrees.
    bounds: list[float] = Field(min_length=4, max_length=4)

    @field_validator("bounds")
    @classmethod
    def _in_order(cls, bounds: list[float]) -> list[float]:
        """West to east and south to north, on the globe: a view Studio's map can draw."""
        west, south, east, north = bounds
        if not (-180 <= west <= east <= 180 and -90 <= south <= north <= 90):
            raise ValueError("bounds are west, south, east, north, in order, in degrees")
        return bounds


class Looking(_Strict):
    """What the screen shows when the question is asked, as counts and words, never ids:
    the Agent says what it is told here and reads no section from it."""

    # How many sections are selected, and the rule that selected them when the chat did.
    selected: int = 0
    selected_by: str | None = None
    # The switch above the list, before the redesign. Still read, so a question from a
    # tab opened before the deploy is not refused; Studio now sends `chosen`.
    scope: Literal["all", "pipelines", "unplaced"] | None = None
    # What the left list chose, in Studio's words: "All sections", "Unplaced" or the
    # pipeline's name.
    chosen: str | None = None
    # The fact the table groups by, in Studio's words ("First seen"); None for none.
    grouped_by: str | None = None
    # The pipelines the map does not draw, by name.
    hidden: list[str] = Field(default_factory=list)
    # Each filter in force, as the Filters panel words it ("State: New York").
    filters: list[str] = Field(default_factory=list)
    # What is typed in the search box.
    query: str | None = None
    # Where the map is, when the person left its chip on the question.
    map_view: MapView | None = None


class Question(_Strict):
    """Everything a question carries. "This" means what is attached; the screen is told
    in `view`, in words and counts, and no section is read from it."""

    words: str
    about: list[QuestionItem] = Field(default_factory=list)
    # Store's key for the network on screen. Without one of NETWORKS the question is
    # refused, never read across every network.
    network: str | None = None
    action: Action | None = None
    view: Looking | None = None


# The draft: what the model writes ---------------------------------------------------------


class DraftRef(_Strict):
    key: str = Field(description="A short local name used in slots: c1, c2, f1.")
    type: Literal["claim", "feature", "link", "worked_out", "lead", "finding"]
    id: str = Field(
        description=(
            "As the tool showed it: a claim's handle (C1), a worked-out item's handle (W1), "
            "a finding's handle (F1) or a feature's id."
        )
    )


# store's attribute keys. A closed list in the schema also keeps the model's output from
# running on inside this one field.
def _a_key(key: str) -> str:
    if key not in RULES:
        raise ValueError(f"{key!r} is not an attribute store has")
    return key


AttributeKey = Annotated[
    str, AfterValidator(_a_key), WithJsonSchema({"enum": list(RULES), "type": "string"})
]


class DraftStatement(_Strict):
    # help and reading come with their behaviours (B10, B12) and their checks.
    kind: Literal[
        "fact",
        "unknown",
        "clarify",
        "refusal",
        "greeting",
        "citation_request",
        "worked_out",
        "lead",
        "finding",
        "not_implemented",
        "help",
        "edit_offer",
        "answer",
        "traced",
        "asked_before",
        "asked_again",
    ]
    topic: (
        Literal[
            "network",
            "tracer",
            "help",
            "unrelated",
            "background",
            "capabilities",
            "towns",
            "map_year",
            "touching",
            "drawn_length",
            "unknown",
            "section",
            "pipeline",
            "edition",
            "claim",
            "citation",
            "proposal",
            "lead",
            "make_pipeline",
            "edit",
            "ask",
            "sources",
            "pipeline_facts",
            "sections_or_lines",
        ]
        | None
    ) = Field(
        default=None,
        description=(
            "For not_implemented: what cannot be done yet (network, tracer, help). "
            " For refusal: unrelated (the default) or background. For help: "
            "capabilities, or why an answer says what it says (towns, map_year, touching, "
            "drawn_length, unknown), what a word means (section, pipeline, edition, claim, "
            "citation, proposal, lead) or how a thing is done (make_pipeline, edit, ask, sources, pipeline_facts). For clarify: sections_or_lines "
            "when that is what the person must say, else empty."
        ),
    )
    attribute: AttributeKey | None = Field(
        default=None,
        description=(
            "For kind unknown: the store attribute key that was checked. For "
            "citation_request: the one to search for (owner, the size, or status for when "
            "it was built)."
        ),
    )
    text: str = Field(
        description=(
            "For answer: your words, a sentence or a list, each value copied as the tools gave "
            "it. For every other kind leave it empty: code writes the line."
        )
    )
    refs: list[DraftRef] = Field(default_factory=list)
    # For citation_request only: what the person gave to steer the search. Code checks
    # that each one is in the person's words, in store or in an earlier finding.
    places: list[str] = Field(
        default_factory=list, description="Towns along the line, as the person wrote them."
    )
    years: list[int] = Field(
        default_factory=list, description="The years to read: [from, to], or empty."
    )
    ruled_out: list[str] = Field(
        default_factory=list, description="Values the person turned down, as written."
    )
    without_places: bool = Field(
        default=False, description="True only when the person said to search without towns."
    )
    value: str | None = Field(
        default=None,
        description=(
            "For edit_offer: the value the person asked to set, copied from their words "
            "exactly as written. Never a value from your memory, a source or a finding. "
            "For asked_again: the earlier question's handle (Q1, Q2) as the prompt lists it."
        ),
    )
    card: bool = Field(
        default=False,
        description=(
            "For answer: true when the person asks about a section, several sections or a line "
            "as a whole. Code draws a section's card, or a table of the sections, under your words, "
            "so `text` is then one or two short sentences. False for a comparison, for one "
            "fact, and for one fact asked of several."
        ),
    )


class Draft(_Strict):
    statements: list[DraftStatement]


# The answer: what Studio renders ----------------------------------------------------------


class Ref(_Strict):
    """What a statement rests on, by store id, so Studio can open it."""

    type: Literal["claim", "citation", "link", "feature", "source", "help", "set"]
    id: str
    # For a claim: which feature it is on, its attribute, and whether it is what is known
    # (accepted), a proposal (candidate) or a value somebody ruled out (rejected).
    feature_id: str | None = None
    attribute: str | None = None
    status: Literal["accepted", "candidate", "rejected", "proposed", "confirmed"] | None = None
    asserter: Literal["person", "pipeline"] | None = None
    # What it opens, named from what was read: a feature by its label or kind and short
    # id; a claim by the feature it is on; a link by what it says. Studio lists sections
    # and pipelines only, so it cannot name a merged trace or a line traced as gone.
    label: str | None = None
    # For a claim: its source as Studio shows it beside the statement ("Example Gazette,
    # vol. 32 no. 3, p. 41"), or None when store holds no source for it.
    source: str | None = None
    # For a claim: the passage its citation quotes and a link to the source, as store
    # holds them, for Studio to show on hover. None when store holds none.
    quote: str | None = None
    url: str | None = None
    # For a claim: what its source does for it (states, map_shows, map_omits, confirms)
    # and, for a map, the date it is as of (EDTF). For Studio's hover card.
    role: str | None = None
    as_of: str | None = None


LeadRule = Literal[
    "neighbour_source",  # a neighbour's claim is cited to a source and page: look there
    "neighbour_owner",  # a neighbour's owner or operator: worth checking here
    "pipeline_claims",  # its pipeline's own owner or operator
    "edition_window",  # the years between the last edition without it and the first with it
    "proposed_link",  # what confirming a proposed same_as or overlaps would carry
    "rejected_value",  # a value ruled out, so it is not proposed again
    "conflict",  # accepted claims that disagree for the same years
    "pipeline_candidate",  # a pipeline a section in none may belong to, and why
]


class Hint(_Strict):
    """A lead handed to cite with a citation request: where to look, not what is true."""

    rule: LeadRule
    text: str
    # The source and page the lead points to, when it rests on a cited claim.
    source: str | None = None


class CitationRequest(_Strict):
    """What a citation request to store would hold (`POST /citation-requests`)."""

    feature_id: str
    attribute_keys: list[str]
    priority: Literal["interactive", "background"] = "interactive"
    # The section's leads for these attributes, as hints for the search. Never a claim.
    hints: list[Hint] = Field(default_factory=list)


class FindingFlag(_Strict):
    """Why a finding is in doubt, in code's words (or the reviewer model's, for unclear)."""

    flag: str
    reason: str


class FindingCheck(_Strict):
    """One check behind a finding's confidence, in words a person reads."""

    label: str
    passed: bool
    note: str = ""


class Finding(_Strict):
    """A passage cite found and checked, for one attribute of one section. Not in store
    until the person proposes it; then it is a candidate claim, never more."""

    handle: str
    section_id: str
    attribute: FindingFact
    value: str
    # When, as the passage gives it: "laying in 1939", "completed in 1939", "by 1939".
    date_words: str
    # The document's own words, as aligned by cite's verifier.
    quote: str
    # Where it was found: the source's name and the document's title.
    source: str
    title: str
    # The page number printed in the journal, when known.
    page: str | None = None
    # The document's date, when the source gives one.
    date: str | None = None
    url: str
    # How sure, 0 to 1: the checks that passed, counted by cite's code. Not a
    # probability.
    confidence: float = Field(ge=0, le=1)
    checks: list[FindingCheck] = Field(default_factory=list)
    # A lead scored below the cut-off or its reviewer was not sure: shown, never proposed.
    lead: bool = False
    flags: list[FindingFlag] = Field(default_factory=list)
    places_matched: list[str] = Field(default_factory=list)
    # Of those, the ones the person typed in.
    places_given: list[str] = Field(default_factory=list)
    # Store already holds this value for the section, and with which status: then it
    # is not "not in store", and Propose is not offered.
    in_store: Literal["accepted", "candidate", "rejected"] | None = None
    # Whether Propose may write it, and if not, why (a lead; a "by" build date, plan D12).
    proposable: bool = True
    not_proposable: str | None = None


class PipelineOffer(_Strict):
    """What a pipeline_offer would propose: Studio sends `section_ids` back, unchanged, in
    the action propose_pipeline. `in_pipeline`: those already confirmed in a pipeline;
    they are proposed too, and stay where they are until a person moves them."""

    section_ids: list[str]
    in_pipeline: list[str] = Field(default_factory=list)


class EditOffer(_Strict):
    """What an edit_offer fills Studio's Edit form with. The person checks it, adds the
    source and saves; the Agent writes nothing."""

    # "sections" opens Edit on these sections; "pipeline" opens Edit pipeline on the one.
    target: Literal["sections", "pipeline"]
    feature_ids: list[str]
    attribute: str
    value: str


ChangeKind = Literal["add", "move", "remove", "make", "rename", "edit"]


class ChangeBasis(_Strict):
    """What a section was when the offer was made. Studio compares it with what it reads
    before it writes: a section that moved since is out of date, and nothing is sent."""

    section_id: str
    # The pipeline it was confirmed part of, or None.
    pipeline_id: str | None = None


class ChangeOffer(_Strict):
    """A change asked for in words, as code read it (change_flow.py). Studio makes it on
    Approve through the same write as its menu and modals; the Agent writes nothing.

    add, move: put `section_ids` in `pipeline_id`. remove: take them out of their own
    pipeline. make: a new pipeline of them, named `name` if given. rename: `pipeline_id`
    gets the name `name`. edit: `attribute` gets `value`, as typed text Studio's rules
    read, on `section_ids` or, with no sections, on `pipeline_id`."""

    id: str
    kind: ChangeKind
    section_ids: list[str] = Field(default_factory=list)
    pipeline_id: str | None = None
    name: str | None = None
    attribute: str | None = None
    value: str | None = None
    # Attached sections the change leaves alone (already there, in no pipeline).
    left_out: list[str] = Field(default_factory=list)
    # Code's sentence for what else happens or stays ("It moves.").
    note: str | None = None
    basis: list[ChangeBasis] = Field(default_factory=list)


class YearsBasis(_Strict):
    """Why a search reads the years it does, for the card to say."""

    # asked: the person's years; maps: between the last printing without the line and
    # the first with it; open: no earlier printing to search back to.
    kind: Literal["asked", "maps", "open"]
    # The first printing that shows the line.
    first: int
    # maps: the last printing that does not.
    without: int | None = None
    # asked: the person's years, [from, to].
    asked: list[int] = Field(default_factory=list)


class RuledOut(_Strict):
    """A value cite is told is not the answer, and who said so."""

    attribute: AttributeKey
    value: str
    # rejected: a claim store holds as rejected; asked: the person turned it down.
    by: Literal["rejected", "asked"]


class SearchOffer(_Strict):
    """A search the guard let through, read out before it runs. Studio sends its id back
    in the action search, with what the person changed on the card (`SearchChange`); the
    request itself stays in the thread."""

    id: str
    section_id: str
    attributes: list[str]
    # Every fact a source can be searched for on this network, by store key, for the
    # card's Add a fact; none in an offer saved before 2026-12-28.
    searchable: list[str] = Field(default_factory=list)
    # Asked for as well, and not something a source can be searched for.
    left_out: list[str] = Field(default_factory=list)
    # The name searched with the towns, from store; none when it has none.
    name: str | None = None
    # The years cite will read, [from, to], when known.
    years: list[int] = Field(default_factory=list)
    places: list[str] = Field(default_factory=list)
    # The towns are code's, along the traced line, not the person's.
    from_line: bool = False
    # False: nothing to search by yet (no towns, no name); Search stays off.
    ready: bool = True
    # Why these years; none in an offer saved before 2026-12-06.
    years_basis: YearsBasis | None = None
    # What cite is told is not the answer.
    ruled_out: list[RuledOut] = Field(default_factory=list)
    # The most pages of our journals the search may read.
    pages: int = CITE_PAGE_READS
    # What cite is told the line carries ("natural gas"), from its network's entry
    # (src/flows/cite_networks.py); none in an offer saved before 2026-12-06.
    line_type: str | None = None


class FoundPart(_Strict):
    """One part of a rule, taken alone: its words and the sections it finds."""

    words: str
    section_ids: list[str]


# How a filter row compares, spelled as Studio's rows spell it (`FilterRow`).
Comparison = Literal[
    "is",
    "is-not",
    "any-of",
    "contains",
    "between",
    "at-least",
    "at-most",
    "unknown",
    "cited",
    "proposal-waiting",
]


class Setting(_Strict):
    """One part of a rule as a filter row of Studio's, or as the setting of its Filters
    panel it was before (`filter`, still sent and read for a thread kept from version
    3). `fact` None: no row says this, and `kept` says why in Studio's words. Studio
    sets a row only where its own count agrees with the found set."""

    words: str
    # One of the filters of contract/screen-commands.json, by its key.
    filter: FilterKey | None = None
    # state: its full name. pipeline: "none". lacking: the attribute's key. size: the
    # network's size fact with its unit.
    value: str | None = None
    # first_shown: years of the map, either end open. length: km, either end open.
    # For a row: the number or year compared.
    low: float | None = None
    high: float | None = None
    # The row: the fact by the catalogue's key ("owner", "state", "first_seen",
    # "length", "*" for any fact), how it compares and the words it compares with.
    fact: str | None = None
    comparison: Comparison | None = None
    values: list[str] = Field(default_factory=list)
    # The row sits in the "Any of these" group.
    any_group: bool = False
    # Why no row says this part ("Studio has no filter for a known value").
    kept: str | None = None


class Fit(_Strict):
    """Where the map goes. One of: a place's bounds (west, south, east, north), these
    sections, this pipeline, or the selection as it is."""

    place: str | None = None
    bounds: tuple[float, float, float, float] | None = None
    section_ids: list[str] = Field(default_factory=list)
    pipeline_id: str | None = None
    selection: bool = False


class Look(_Strict):
    """Something to look at, never to change: what the screen shows said back, why a
    section is not on it, or a thing opened (a section, a fact's sources, a pipeline,
    the Filters panel). Never a window that edits. The thing is the attached one, by
    id, or the person's own words for it, which Studio finds by code or by name."""

    what: Literal["view", "why_hidden", "section", "sources", "pipeline", "filters"]
    section_id: str | None = None
    pipeline_id: str | None = None
    named: str | None = None
    # sources: the fact, in the person's word ("owner", "first seen").
    attribute: str | None = None
    # view: what the screen showed with the question, in code's words.
    said: str | None = None


# The map's colours for a pipeline before version 5: still read in a thread kept from
# then, never written now (C11: colour_set takes its place, in the chart colours).
PipelineColour = Literal["teal", "slate", "brown", "pink", "olive", "navy"]


class Choose(_Strict):
    """What the left list shows: every section, those in no pipeline, or a pipeline,
    by id when attached or by the person's words for it, which Studio finds by name."""

    kind: Literal["all", "unplaced", "pipeline"]
    pipeline_id: str | None = None
    named: str | None = None


class Style(_Strict):
    """How the map draws one pipeline: its colour, shown or hidden, its name on its
    lines. Only the parts given change. The pipeline is the attached one, by id, or
    the person's words for it."""

    pipeline_id: str | None = None
    named: str | None = None
    colour: PipelineColour | None = None
    hidden: bool | None = None
    label: bool | None = None


class ColourBy(_Strict):
    """Colour every line by a fact (KTD9): by the table's key for it ("owner", "size",
    "first_seen", "state"). Studio gives the five largest groups a chart colour each,
    the rest one grey and Unknown its own; weight and dash keep their meaning."""

    fact: str


# A set's colour on the map: the colour the person asked for (the owner, 2026-12-14),
# each a token Studio has. Never chart-1, the selection's blue: a coloured set that is
# also selected must still read apart.
MapColour = Literal[
    "red", "green", "orange", "purple", "yellow", "chart-2", "chart-3", "chart-4", "chart-5"
]


class ColourSet(_Strict):
    """One set in a colour of its own (KTD9): the attached sections, the attached
    pipeline, a pipeline by the person's words for it, or the selection as it is, in the
    colour the person asked for. A word with no colour on the map (pink, teal) is drawn
    in the default, purple, and named in `asked`, for Studio to say so."""

    section_ids: list[str] = Field(default_factory=list)
    pipeline_id: str | None = None
    named: str | None = None
    selection: bool = False
    colour: MapColour
    fade_others: bool = False
    asked: str | None = None


class ViewChange(_Strict):
    """A change to the view, for Studio to make as a click would. Nothing in store
    changes. The sections are the set a rule found across the network; Studio selects
    the ones the screen shows and words the line with its own counts."""

    id: str
    # True: the person told the Agent to, so Studio makes it when it arrives. False:
    # they asked a question, and it is a button under the answer.
    told: bool
    # What the found set does to the selection; None when only the map moves.
    select: Literal["replace", "add", "narrow", "drop"] | None = None
    section_ids: list[str] = Field(default_factory=list)
    # The rule in code's words ("in New York and in no pipeline").
    rule: str = ""
    # Store's list was cut off: the set may be incomplete.
    cut_short: bool = False
    # Nothing found by several rules together: each rule alone.
    parts: list[FoundPart] = Field(default_factory=list)
    fit: Fit | None = None
    # set: the person told the Agent to filter, and `settings` are what to set; the
    # selection is left alone. clear: every filter off. None with settings: a bridge,
    # "Filter to these", on a select answer.
    filter: Literal["set", "clear"] | None = None
    # Each part of the rule, in order, as a filter or as none.
    settings: list[Setting] = Field(default_factory=list)
    look: Look | None = None
    # What the left list shows.
    choose: Choose | None = None
    # The fact the table groups by, by the catalogue's key ("state"); "none" for no
    # grouping.
    group: str | None = None
    style: Style | None = None
    # How the map colours lines, for this person and this visit only (version 5).
    colour_by: ColourBy | None = None
    colour_set: ColourSet | None = None
    # False: `section_ids` is no set a rule found. The model named the filters straight
    # from the catalogue (set_filters) and nothing was read: Studio sets them and counts
    # what shows, with no found set to check them against.
    found: bool = True
    # The network the question was asked on (its key, "gas"), set by code from the
    # question, never by the model: Studio makes the change only on that network's
    # screen (plan 2026-12-14-002, C8). None in an answer kept from before.
    network: str | None = None


class NextStep(_Strict):
    """What can be done next about a line of an answer, as a button under it (Figma
    section 34). A press spends and writes nothing. search and add: the Agent answers
    with the search card or the change card, whose own button acts. show: Studio selects
    the section and moves the map to it. set: Studio opens its edit window on the
    attribute, where a person sets it by hand with a source."""

    id: str
    kind: Literal["search", "add", "show", "set"]
    # The button's words, code's: "Search our sources for the owner".
    label: str
    section_id: str
    attribute: str | None = None
    # For add: the pipeline the section would go in.
    pipeline_id: str | None = None


class JournalSnippet(_Strict):
    """A few words of a page. `spans`: where the words searched for stand in it, as
    [start, end)."""

    text: str
    spans: list[tuple[int, int]] = Field(default_factory=list)


class JournalPage(_Strict):
    """A page of our journals a search listed. It mentions the name or a town: never
    evidence by itself."""

    title: str
    # The page number printed in the journal, when known.
    page: str | None = None
    url: str
    # The best first.
    snippets: list[JournalSnippet] = Field(default_factory=list)
    opened: bool = False


JournalStep = Literal[
    "name",
    "name_and_town",
    "two_towns",
    "town_and_line",
    "town_and_fact",
    "wider_years",
    "town_alone",
]


class JournalQuery(_Strict):
    """One question put to our journals in a search. `together`: a passage holds one
    phrase of every group; `without`: and none of these."""

    by: Literal["code", "model"]
    step: JournalStep | None = None
    together: list[list[str]]
    without: list[str] = Field(default_factory=list)
    years: tuple[int, int]
    passages: int
    pages: int


class JournalsSearched(_Strict):
    """What a search of our journals matched, listed and opened."""

    passages: int
    listed: int
    strength: Literal["strong", "weak"] | None = None
    empty: Literal["years", "towns"] | None = None
    queries: list[JournalQuery] = Field(default_factory=list)
    # None while the search runs.
    opened: int | None = None
    # Best first; none while the search runs.
    pages: list[JournalPage] = Field(default_factory=list)


class Piece(_Strict):
    text: str
    kind: Literal["words", "value", "thing", "unknown", "proposed"] = "words"
    ref: int | None = Field(default=None, ge=0)
    sources: list[int] = Field(default_factory=list)


class Line(_Strict):
    item: bool = False
    pieces: list[Piece]


class Statement(_Strict):
    kind: StatementKind
    text: str
    refs: list[Ref] = Field(default_factory=list)
    lines: list[Line] = Field(default_factory=list)
    # For kind unknown: what was looked for and not found.
    attribute: str | None = None
    # For kind citation_request: the request, ready for step 2 to send.
    request: CitationRequest | None = None
    # For kind lead: the rule that found it.
    rule: LeadRule | None = None
    # For kind finding: the passage, with everything Studio shows and Propose writes.
    finding: Finding | None = None
    # For kind pipeline_offer: the sections the Confirmation would propose.
    pipeline: PipelineOffer | None = None
    # For kind edit_offer: what Studio's Edit form is opened with.
    edit: "EditOffer | None" = None
    # For kind change_offer: the change, for Studio to make on Approve.
    change: ChangeOffer | None = None
    # For kind search_offer: the search, for Studio to start on Search.
    search: SearchOffer | None = None
    # For kind view_change: the change, for Studio to make.
    view: ViewChange | None = None
    # For kind widget: what Studio draws.
    widget: WidgetSpec | None = None
    # A web step's searches, in answers saved before 2026-12-27; a search reads our
    # journals only since.
    queries: list[str] = Field(default_factory=list)
    # For kind search_step on our journals: the counts, and the pages listed.
    journals: JournalsSearched | None = None
    # For kinds unknown and lead: what can be done next, as buttons under the line.
    way: list[NextStep] = Field(default_factory=list)
    # Its second line, in grey, under the first: for a lead with a next step, why it is a
    # lead and who decides (Figma section 34); for an edit_offer, what the person does
    # in the Edit window (section 36, board B).
    note: str | None = None


class Answer(_Strict):
    """Only an answer that passed the grounding check is `checked`, and Studio shows no
    other."""

    version: int = CONTRACT_VERSION
    checked: bool = False
    statements: list[Statement]
    # A follow-up: nothing was attached, so the answer is about these, the things of
    # the person's last question, read again for this one. Studio says so above it.
    carried: list[Ref] = Field(default_factory=list)


# The section pack: what code works out about one section, for the chat and for cite ---


class PackClaim(_Strict):
    """A claim store holds, as code words it. `handle` is how the model names it (C1)."""

    handle: str
    id: str
    attribute: str
    value: str
    period: str
    status: Literal["accepted", "candidate", "rejected"]
    source: str | None = None


class PackLink(_Strict):
    """A link store holds from or to the section, and what is at its other end."""

    id: str
    relation: Literal["same_as", "overlaps", "split_into", "part_of", "parallel_to"]
    status: Literal["proposed", "confirmed", "rejected"]
    other_id: str
    other: str
    score: float | None = None


class Neighbour(_Strict):
    """A section drawn touching this one: a line end within the tolerance of the other
    line. A clue, never proof that the pipes joined."""

    section_id: str
    name: str
    meets: Literal["end_to_end", "end_to_middle", "middle_to_end"]
    gap_m: float
    claims: list[PackClaim] = Field(default_factory=list)


class WorkedOut(_Strict):
    """A fact code worked out from what store holds, with what from. Never a claim."""

    handle: str
    what: Literal[
        "first_edition",
        "removal",
        "not_traced_later",
        "pipeline",
        "same_pipe",
        "split",
        "overlap",
        "parallel",
        "link",
        "drawn_touching",
        "nearby",
        # Where the traced line lies (today's towns, states) and how long it is drawn.
        "place",
        "length",
        # What is not known yet: when it was built; which facts no source gives.
        "built",
        "missing",
        # Several sections taken together: compared, or summarised (together.py).
        "together",
        # Sections across the whole network that match a rule, counted (network.py).
        "network",
        # Sections counted into groups by a fact or by edition, drawn as a chart
        # (counts.py).
        "count",
    ]
    text: str
    rests_on: list[str] = Field(default_factory=list)
    # The values in it, by name (km, towns, year): what a sentence the model writes may
    # put in through a slot ({w1.km}). Words code made; never typed by the model.
    values: dict[str, str] = Field(default_factory=dict)


class Lead(_Strict):
    """Somewhere to look, found by a fixed rule. Not in store, never written to it.
    `backing` counts the independent things it rests on; more ranks higher."""

    handle: str
    rule: LeadRule
    text: str
    # The attribute it would help find, if one: a citation request carries it as a hint.
    attribute: str | None = None
    # The source and page it points to or rests on, when one: cite's best place to look.
    source: str | None = None
    rests_on: list[str] = Field(default_factory=list)
    backing: int = 1


class SectionPack(_Strict):
    """Everything code can say about one section from store: the chat answers from it
    and cite takes it as its brief. Fields follow cite's input (ids, line type, name,
    states, place names, observations). States and places are worked out from the traced
    line: today's towns, never a claim."""

    version: int = 1
    section_id: str
    network: str | None = None
    name: str | None = None
    # (longitude, latitude) of the line's two ends, WGS 84.
    endpoints: list[tuple[float, float]] = Field(default_factory=list)
    states: list[str] = Field(default_factory=list)
    places: list[str] = Field(default_factory=list)
    claims: list[PackClaim] = Field(default_factory=list)
    pipeline_id: str | None = None
    pipeline_claims: list[PackClaim] = Field(default_factory=list)
    links: list[PackLink] = Field(default_factory=list)
    neighbours: list[Neighbour] = Field(default_factory=list)
    worked_out: list[WorkedOut] = Field(default_factory=list)
    leads: list[Lead] = Field(default_factory=list)
