"""What a tool sends for a widget: the same shape as Studio's `widget-spec.ts` (Figma "One
shell, nine blocks", `115:1700`). Code builds it from a tool's artifact; the model never
writes one, it only names the artifact's handle. It carries no layout, colours or markup,
so a widget cannot look wrong whatever the model writes. Studio's contract test walks both
schemas, so a value added on one side and not the other fails there."""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

ToolKey = Literal[
    "filter",
    "style",
    "column",
    "store",
    "count",
    "places",
    "journals",
    "web",
    "history",
    "help",
    "map",
]
SeriesColour = Literal["chart-1", "chart-2", "chart-3", "chart-4", "chart-5", "unknown", "muted"]
# A line's colour on the map: a series colour, a set's state colour, or one of
# the map's six line colours a group by a fact takes (Figma 121:105).
LineColour = Literal[
    "chart-1",
    "chart-2",
    "chart-3",
    "chart-4",
    "chart-5",
    "unknown",
    "muted",
    "red",
    "green",
    "orange",
    "purple",
    "yellow",
    "pine",
    "slate",
    "brown",
    "rose",
    "moss",
    "navy",
]

Text = Annotated[str, Field(min_length=1)]
Count = Annotated[int, Field(ge=0)]
Amount = Annotated[float, Field(ge=0)]


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Condition(_Strict):
    fact: Text
    comparison: Text
    # None is Unknown, said as the word, never a blank.
    value: str | None


class ConditionsBlock(_Strict):
    kind: Literal["conditions"]
    conditions: list[Condition]
    # How many pass, of how many: drawn as a share bar.
    shown: Count
    of: Annotated[int, Field(gt=0)]
    note: str | None = None
    unknown: Literal["kept", "left out"] | None = None


class FactRow(_Strict):
    label: Text
    value: str | None
    note: str | None = None


class FactsSummary(_Strict):
    # How many of the facts are cited, only proposed, and Unknown (Figma `122:140`).
    cited: Count
    proposed: Count
    unknown: Count


class FactsBlock(_Strict):
    kind: Literal["facts"]
    rows: list[FactRow]
    summary: FactsSummary | None = None


class TableBlock(_Strict):
    kind: Literal["table"]
    # Up to four; the first names the row.
    columns: Annotated[list[Text], Field(min_length=1, max_length=4)]
    rows: list[list[str | None]]
    # How many rows there are in all, when more than are sent.
    total: Annotated[int, Field(gt=0)] | None = None


class Tick(_Strict):
    id: Text
    label: Text
    kind: str
    note: str | None = None
    ticked: bool


class TicksBlock(_Strict):
    kind: Literal["ticks"]
    items: list[Tick]


class TimelineEntry(_Strict):
    who: Text
    did: Literal["accepted", "proposed", "rejected", "set", "replaced"]
    what: Text
    when: Text
    # When it was made (ISO 8601), for Studio to say in the reader's own day and time
    # ("Today 14:20"); `when` is said where it is not sent.
    at: str | None = Field(default=None, exclude_if=lambda at: at is None)


class Holds(_Strict):
    value: str | None
    cited: bool


class TimelineBlock(_Strict):
    kind: Literal["timeline"]
    entries: list[TimelineEntry]
    holds: Holds | None = None


class StepsBlock(_Strict):
    kind: Literal["steps"]
    steps: Annotated[list[Text], Field(min_length=1)]


class LegendItem(_Strict):
    label: Text
    count: Count
    colour: LineColour


class LegendBlock(_Strict):
    kind: Literal["legend"]
    items: list[LegendItem]


class Passage(_Strict):
    source: Text
    date: str
    page: str
    words: Text
    # The part of the words that matched, drawn in bold.
    match: str | None = None


class QuotesBlock(_Strict):
    kind: Literal["quotes"]
    terms: list[Text]
    scope: str
    shown: str
    passages: list[Passage]


class ContextThing(_Strict):
    id: Text
    kind: Literal["selection", "view", "editions"]
    label: Text
    value: Text
    note: str | None = None


class ContextBlock(_Strict):
    kind: Literal["context"]
    things: list[ContextThing]


class SetColourBlock(_Strict):
    kind: Literal["set-colour"]
    set: Text
    colour: LineColour
    fade: bool
    note: str | None = None


class Bar(_Strict):
    # None is the Unknown group, always drawn last.
    label: Text | None
    value: Amount


class BarsBlock(_Strict):
    kind: Literal["bars"]
    direction: Literal["across", "up"]
    unit: str
    rows: list[Bar]
    # What the groups are ("owner", "voltage"): heads the table's first column; absent
    # reads "Group".
    group: Annotated[str, Field(min_length=1)] | None = None


class Series(_Strict):
    key: Text
    label: Text
    colour: SeriesColour


class Point(_Strict):
    at: Text
    values: dict[str, Amount]


class AreaBlock(_Strict):
    kind: Literal["area"]
    unit: str
    series: Annotated[list[Series], Field(min_length=1, max_length=3)]
    points: list[Point]
    # What one point is, said after its `at` ("edition": "1950 edition"); absent reads
    # "edition".
    point: Annotated[str, Field(min_length=1)] | None = None


class DonutPart(_Strict):
    label: Text
    value: Amount
    state: Literal["cited", "proposed", "unknown", "other"]


class DonutBlock(_Strict):
    kind: Literal["donut"]
    total: Text
    # Two to four parts that add up; more is a bar chart (Figma `118:241`).
    parts: Annotated[list[DonutPart], Field(min_length=2, max_length=4)]
    # What the parts count ("lines") and what they are ("owner"): the table's headings;
    # absent read "Sections" and "Part".
    unit: Annotated[str, Field(min_length=1)] | None = None
    group: Annotated[str, Field(min_length=1)] | None = None


Block = Annotated[
    ConditionsBlock
    | FactsBlock
    | TableBlock
    | TicksBlock
    | TimelineBlock
    | StepsBlock
    | LegendBlock
    | QuotesBlock
    | ContextBlock
    | SetColourBlock
    | BarsBlock
    | AreaBlock
    | DonutBlock,
    Field(discriminator="kind"),
]


class CountMeta(_Strict):
    kind: Literal["count"]
    text: Text


class SwitchMeta(_Strict):
    kind: Literal["switch"]
    options: Annotated[list[Text], Field(min_length=2, max_length=3)]
    chosen: Text


class WidgetAction(_Strict):
    id: Text
    # The verb and its object: "Select 214", "Show all 612".
    label: Text
    # The next step this press asks the Agent for, by the id the thread keeps it under
    # (a search card); none for a press Studio makes itself, and then left out.
    offer: str | None = Field(default=None, exclude_if=lambda offer: offer is None)


class WidgetSpec(_Strict):
    id: Text
    tool: ToolKey
    title: Text
    meta: CountMeta | SwitchMeta | None = None
    blocks: Annotated[list[Block], Field(min_length=1, max_length=3)]
    # Where it read from: "From store · 1955 edition". Always said.
    source: Text
    # It changed what the person sees, so Undo puts it back.
    undo: bool
    # At most two; the last is the next step.
    actions: Annotated[list[WidgetAction], Field(max_length=2)]
    # The sections behind what can be selected, by a group's label as the chart reads it
    # ("Unknown" for the Unknown group), by a point's `at` over editions, or by an
    # action's id. Studio selects the ones the
    # screen shows, as a click would (version 5, C9).
    sets: dict[str, list[str]] = Field(default_factory=dict)
