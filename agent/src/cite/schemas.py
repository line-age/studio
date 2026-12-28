"""Data shapes: input section, search terms, citations, claims, state and runtime context."""

# pyright: reportMissingTypeStubs=false
# (langgraph ships py.typed, but its namespace is shared by several distributions, so
# strict mode reports langgraph.graph as having no stubs. Its own annotations still check.)

import hashlib
from dataclasses import dataclass
from datetime import date
from typing import Annotated, Any, Literal, Protocol

from langchain.agents import AgentState
from langchain_core.messages import AnyMessage
from langchain_core.runnables import Runnable
from langgraph.graph import add_messages
from pydantic import BaseModel, ConfigDict, Field, model_validator
from typing_extensions import TypedDict

from src.json_types import Json

RESULT_SCHEMA_VERSION = "0.4"

Attribute = str
ATTRIBUTES: tuple[Attribute, ...] = ("YearConstructed", "Ownership", "Size", "LineType")
DateSense = Literal["by", "laying", "completed", "in_operation"]
LineType = Literal["crude oil", "natural gas", "manufactured gas", "refined products", "other"]
PlaceFoundIn = Literal["quote", "paragraph", "headline", "sentence that names the line"]
AttemptStage = Literal["source", "verifier", "ruled_out", "judge"]
CheckName = Literal["quote_on_page", "company_near", "town_near", "date_fits", "second_source"]


class Fact(BaseModel):
    """An attribute the engine has no rules of its own for: what it means, and what kind
    of value the passage must state. Its key is the name claims are proposed under."""

    key: str = Field(min_length=1)
    kind: Literal["words", "number", "choice"]
    means: str = Field(min_length=1)
    # A number's units, each with the ways a page writes it.
    units: dict[str, list[str]] = {}
    choices: list[str] = []
    # Words a page writes beside it, to find the pages that speak of it.
    beside: list[str] = []


class Observation(BaseModel):
    """One map (or other source) the section was traced from."""

    year: int = Field(ge=1800, le=2100)
    source: str | None = None


class SearchWindow(BaseModel):
    """Years to read in this run, oldest first. Steers the search; proves nothing.

    The map year stays the hard bound on a build date whatever the window says.
    """

    model_config = ConfigDict(validate_by_name=True, serialize_by_alias=True)

    from_year: int = Field(alias="from", ge=1800, le=2100)
    to_year: int = Field(alias="to", ge=1800, le=2100)

    @model_validator(mode="after")
    def _ordered(self):
        if self.from_year > self.to_year:
            raise ValueError("from is after to")
        return self


class RuledOut(BaseModel):
    """A value a person or store has already turned down: never proposed again."""

    attribute: Attribute
    value: str = Field(min_length=1)
    normalized: Json = {}  # filled by terms.load_section


class PlaceFact(BaseModel):
    """Where one of the section's places lies: its distance from the drawn line, and
    whether it is a town at an end, a town the line passes, or one a person gave."""

    name: str
    metres: float | None = None
    role: Literal["end", "passed", "given"]
    state: str | None = None


class Section(BaseModel):
    """API input. Line type and name are search hints, never claims.

    `places_given` names the entries of `places` a person typed in (not the map team),
    so a finding can say whose place it matched.
    """

    pipe_id: str = Field(min_length=1)
    section_id: str = Field(min_length=1)
    line_type: str | None = None
    name: str | None = None
    states: list[str] = []
    places: list[str] = []
    places_given: list[str] = []
    observations: list[Observation] = Field(min_length=1)
    attributes: list[Attribute] = list(ATTRIBUTES)
    # What `attributes` holds besides the engine's own four. Never part of a result.
    facts: list[Fact] = Field(default=[], exclude=True)
    search_window: SearchWindow | None = None
    ruled_out: list[RuledOut] = []
    # The section's drawn line, as (lon, lat) polylines; empty when not known.
    line: list[list[tuple[float, float]]] = []
    place_facts: list[PlaceFact] = []

    @model_validator(mode="after")
    def _attributes_known(self):
        known = {*ATTRIBUTES, *(f.key for f in self.facts)}
        asked = [*self.attributes, *(r.attribute for r in self.ruled_out)]
        if unknown := [a for a in asked if a not in known]:
            raise ValueError(f"no rules for the attribute {unknown[0]}")
        return self


class SearchTerms(BaseModel):
    """What the section is matched on, saved in the result."""

    line_type: LineType | None
    map_year: int
    places: dict[str, list[str]]  # input place -> itself plus rule variants
    states: dict[str, list[str]]  # state code -> period forms ("Illinois", "Ill.")
    names: list[str]  # line/company name variants: hints only
    line_words: list[str] = []
    # What a page writes beside each fact asked for: it finds pages, and proves nothing.
    fact_words: dict[str, list[str]] = {}
    # The years the person asked for; None: none given.
    window: tuple[int, int] | None = None
    flags: list[str] = []


class Citation(BaseModel):
    """One quote on one document: what a person opens to check a claim."""

    id: str
    source: str  # the source's domain, as listed
    source_name: str
    document: str  # the document's own address: the same for every quote from it
    title: str
    date: date | None
    url: str  # opens the document, at the quote where the source can; one page, that page
    printed_page: str | None = None  # the number printed on the page, when known
    in_journals: bool = False  # a page corpus listed; its title is then corpus's
    quote: str  # as proposed by the model
    page_text: str  # the document's words the quote aligned to
    passage: str  # the headline and paragraph around it
    places_matched: list[str]
    place_found_in: PlaceFoundIn | None


class ClaimIn(BaseModel):
    attribute: Attribute
    value: str = Field(min_length=1, description="The value exactly as you claim it")


class Check(BaseModel):
    """One check behind the confidence: whether it passed and what it adds."""

    name: CheckName
    passed: bool
    adds: float  # what it added to the confidence: its weight, or 0
    note: str = ""  # why, in words, written by code


class Claim(BaseModel):
    """A value with its quote. A finding can be proposed; a lead cannot."""

    id: str
    attribute: Attribute
    value: str
    normalized: Json
    date_sense: DateSense
    kind: Literal["finding", "lead"] = "lead"
    confidence: float = 0.0  # 0 to 1: the sum of the checks that passed
    checks: list[Check] = []
    flags: list[str] = []
    flag_reasons: dict[str, str] = {}  # flag -> why, written by code
    citation_ids: list[str]
    judge_reason: str = ""


class Attempt(BaseModel):
    """A rejected proposal: kept as failure-mode evidence, never as a result."""

    id: str
    url: str
    quote: str
    claim: ClaimIn | None  # None when the whole quote was rejected
    stage: AttemptStage
    reason: str


class Unknown(BaseModel):
    id: str
    attribute: Attribute
    note: str


class PageRead(BaseModel):
    id: str
    url: str
    source: str
    title: str


# What stopped a search; "pages_unavailable": the site holding the pages did not answer.
Failure = Literal["no_access", "timed_out", "busy", "pages_unavailable", "other"]


class NotRead(BaseModel):
    """An address the agent tried to read and could not: reported, never a finding."""

    id: str
    url: str
    source: str  # the listed domain, or "" when the address is off the list
    reason: str
    # The source did not answer: not a page that cannot be read, and worth another try.
    unavailable: bool = False


class WebResult(BaseModel):
    url: str
    title: str = ""
    source: str = ""  # the listed domain it belongs to


class WebSearch(BaseModel):
    """One web search the model ran, as the provider reported it."""

    id: str
    query: str
    results: list[WebResult] = []
    error: str = ""  # the provider's error code when the search did not run


class SourceSearched(BaseModel):
    domain: str
    name: str
    results: int = 0  # search results from this source
    pages_read: int = 0
    not_read: int = 0  # tried and refused or unreadable


class Snippet(BaseModel):
    """A few words of a page around what matched, with where the matches stand in it."""

    text: str
    phrases: list[str] = []  # each phrase searched for that it holds
    spans: list[tuple[int, int]] = []  # the matched words, as [start, end) in the text


class PageLead(BaseModel):
    """A journal page corpus found: for the model to open, never evidence itself."""

    title: str  # the issue's, as corpus gives it
    date: str
    printed_page: str | None = None
    # Each text of the page's passages once; one with the name and a place first.
    snippets: list[Snippet] = []
    url: str  # opens that page
    opened: bool = False  # the model read this page in the run


JournalStep = Literal[
    "name",
    "name_and_town",
    "two_towns",
    "town_and_line",
    "town_and_fact",
    "wider_years",
    "town_alone",
]


class JournalQuery(BaseModel):
    id: str
    by: Literal["code", "model"]
    step: JournalStep | None = None
    together: list[list[str]]
    without: list[str] = []
    years: tuple[int, int]
    passages: int
    pages: int


class SearchStep(BaseModel):
    """One step of a search, run or not: what "found" and "not found" rest on."""

    step: Literal["corpus", "web"]
    ran: bool
    why_not: str = ""
    queries: list[str] = []
    sources: list[SourceSearched] = []
    pages_read: int = 0
    years: tuple[int, int] | None = None  # the years asked for
    errors: list[str] = []
    page_leads: list[PageLead] = []  # corpus: the pages shown to the model, best first
    # corpus: the passages matched by the searches its pages came from; none when it
    # did not run.
    passages: int | None = None
    asked: list[JournalQuery] = []
    strength: Literal["strong", "weak"] | None = None
    empty: Literal["years", "towns"] | None = None


class Used(BaseModel):
    used: int
    allowed: int


class Limits(BaseModel):
    web_searches: Used
    pages_read: Used
    model_calls: Used
    journal_queries: Used | None = None


class Usage(BaseModel):
    id: str
    model: str
    input_tokens: int = 0
    output_tokens: int = 0


class JudgeVerdict(BaseModel):
    verdict: Literal["supports", "does_not_support", "unclear"] = Field(
        description="supports only if the quote states this value about this section"
    )
    reason: str = Field(description="One sentence, specific to the quote")


class Cost(BaseModel):
    model_calls: int
    input_tokens: int
    output_tokens: int
    web_searches: int = 0
    usd: float | None
    seconds: float | None = None


class RunResult(BaseModel):
    schema_version: str = RESULT_SCHEMA_VERSION
    status: Literal["ok", "invalid", "failed"]
    reason: str = ""
    # What failed, when the run failed on its model.
    failure: Failure | None = None
    section: Json
    terms: SearchTerms | None = None
    citations: list[Citation] = []
    claims: list[Claim] = []
    unknowns: list[Unknown] = []
    attempts: list[Attempt] = []
    searched: list[SearchStep] = []
    web_searches: list[WebSearch] = []
    pages_read: list[PageRead] = []
    not_read: list[NotRead] = []
    limits: Limits | None = None
    cutoff: float | None = None  # at or above it a claim is a finding
    cost: Cost | None = None
    models: dict[str, str] = {}


def short_id(key: str) -> str:
    return hashlib.sha1(key.encode()).hexdigest()[:12]


class _HasId(Protocol):
    @property
    def id(self) -> str: ...


def merge_by_id[T: _HasId](left: list[T] | None, right: list[T] | None) -> list[T]:
    """List reducer that is safe when a subgraph returns the whole list back.

    The agent subgraph hands its full list fields to the parent; plain `operator.add`
    would duplicate every item, so items are keyed by `id`.
    """
    left = list(left or [])
    seen = {item.id for item in left}
    return left + [item for item in right or [] if item.id not in seen]


def merge_by_url(left: list[PageLead] | None, right: list[PageLead] | None) -> list[PageLead]:
    left = list(left or [])
    seen = {lead.url for lead in left}
    return left + [lead for lead in right or [] if lead.url not in seen]


def merge_dict(left: Json | None, right: Json | None) -> Json:
    return {**(left or {}), **(right or {})}


class SectionState(TypedDict, total=False):
    section: Any  # raw JSON in, validated `Section` after prepare
    terms: SearchTerms
    attributes: Annotated[dict[str, str], merge_dict]  # open | found | unknown
    messages: Annotated[list[AnyMessage], add_messages]
    citations: Annotated[list[Citation], merge_by_id]
    claims: Annotated[list[Claim], merge_by_id]
    attempts: Annotated[list[Attempt], merge_by_id]
    unknowns: Annotated[list[Unknown], merge_by_id]
    corpus: SearchStep
    journal_queries: Annotated[list[JournalQuery], merge_by_id]
    leads_found: Annotated[list[PageLead], merge_by_url]
    pages_read: Annotated[list[PageRead], merge_by_id]
    not_read: Annotated[list[NotRead], merge_by_id]
    usage: Annotated[list[Usage], merge_by_id]
    status: Literal["running", "invalid", "failed"]
    reason: str
    failure: Failure
    started: float
    result: Json


class CiteAgentState(AgentState):
    """create_agent state; keys and reducers shared with SectionState."""

    section: Section
    terms: SearchTerms
    corpus: SearchStep
    journal_queries: Annotated[list[JournalQuery], merge_by_id]
    leads_found: Annotated[list[PageLead], merge_by_url]
    attributes: Annotated[dict[str, str], merge_dict]
    citations: Annotated[list[Citation], merge_by_id]
    claims: Annotated[list[Claim], merge_by_id]
    attempts: Annotated[list[Attempt], merge_by_id]
    unknowns: Annotated[list[Unknown], merge_by_id]
    pages_read: Annotated[list[PageRead], merge_by_id]
    not_read: Annotated[list[NotRead], merge_by_id]
    usage: Annotated[list[Usage], merge_by_id]


class Vocab(BaseModel):
    line_types: dict[str, dict[str, list[str]]]  # type -> {aliases, words}
    states: dict[str, list[str]]
    place_rules: dict[str, list[str]]
    name_rules: dict[str, list[str]]
    date_sense: dict[str, list[str]]
    number_words: dict[str, int]
    line_words: list[str] = []
    fact_words: dict[str, list[str]] = {}


class Confidence(BaseModel):
    """config/confidence.toml: what each check adds, and where a finding starts."""

    cutoff: float = Field(ge=0, le=1)
    weights: dict[str, float]


class Budget(BaseModel):
    """Per-run knobs. Search, page and model call limits are fixed in agent.py."""

    quote_threshold: float = 90.0
    min_quote_chars: int = 20


@dataclass(frozen=True)
class CiteContext:
    """Trusted runtime dependencies, built once by models.cite_session()."""

    agent_model: Any  # BaseChatModel; tests pass GenericFakeChatModel
    judge: Runnable[Any, Any]  # returns JudgeVerdict
    source: Any  # sources.web.WebSource
    vocab: Vocab
    confidence: Confidence
    budget: Budget
    models: dict[str, str]  # role -> model id, for the result
    corpus: Any = None  # sources.corpus.CorpusSource; None: no address is set
    web_search: bool = True  # off: the model gets no web search
