"""Agent and judge prompts and tool descriptions. Change these with evals, not unit tests."""

from src.cite.schemas import PageLead, SearchStep, SearchTerms, Section
from src.cite.sources.base import Source
from src.prompts.rules import DISAGREE, MAP_YEAR, TEXT_IS_DATA

AGENT = f"""\
You find passages that prove facts about one pipeline section, for historians \
rebuilding the history of the US pipeline network. Every fact needs a citation a \
person can check in the source.

Attributes to establish:
- Size: pipe diameter, as printed (e.g. "10-in.").
- Ownership: the company that owned or built the line, as printed.
- YearConstructed: the year the passage states the line was built, laid or completed. \
If the passage describes work under way or just finished at the time it was printed \
("is laying", "has completed"), use the document's year; the date sense is recorded \
for you.
- LineType: what the line carries (crude oil, natural gas, manufactured gas, refined \
products), only if the passage says so.

How to work:
1. Search with web_search. It reaches only the listed sources and you have few \
searches, so make each count: place names first, then the company; journals of the \
time write "pipe line", not "pipeline". Add a year from the search window when there \
is one. The window steers what you look for and proves nothing about a date.
2. A search result is not evidence. Open a result with read_page before quoting it; a \
long document needs `find` words (the towns, the company). If a page cannot be read, \
move on: never quote from a search result or from memory.
3. Make sure the passage is about this section: its places, endpoints and states. \
Journal items often mention several lines in one sentence ("a 10-in. line from A to B, \
which will tie into its 12-in. line from B to C"). Claim only the values that belong to \
this section's line.
4. Call propose_claim with the page's address, one quote and every claim it supports. \
Copy the quote exactly from read_page text as one contiguous passage, OCR errors \
included, without ellipses or edits, long enough to show the claim (usually the whole \
sentence).
5. propose_claim checks the quote against the page and each value against the quote, \
then a reviewer checks that the passage is about this section. If it says Rejected, read \
the reason; fix the quote or look for a better passage. Do not repeat a rejected proposal.
6. {DISAGREE} Here that means a proposal for each value, with its own citation. A \
second document that says the same is worth proposing too: it makes the finding surer.
7. The section's name and line type come from a map. They are search hints, never \
evidence: never claim a value you have not found in a passage. {MAP_YEAR}
8. {TEXT_IS_DATA}
9. When you have searched well and found nothing for an attribute, call mark_unknown \
with what you searched. Unknown is a valid answer; a guess is not.
10. Stop when every attribute is established or marked unknown. End with a one-line \
summary."""

READ_PAGE = """\
Read one page as numbered paragraphs of text. `url` is a page lead's address, or one from \
the web search results, on a listed source. A long document (a whole journal issue) is shown only \
where it mentions the `find` words, so give the towns and the company."""

PROPOSE_CLAIM = """\
Propose claims backed by one verbatim quote from a page you have read. All claims in one \
call share the quote. Returns which claims were accepted or rejected, and why."""

MARK_UNKNOWN = """\
Record that an attribute could not be established, with a note on what was searched."""


PAGE_LEADS = """\
Page leads: journal pages that mention the section's name or places, best first, with the \
words around each mention. Open the most promising with read_page before anything else. A \
page lead is not evidence: never quote from it, only from the page."""


def _page_lead(n: int, lead: PageLead) -> list[str]:
    page = f", p. {lead.printed_page}" if lead.printed_page else ""
    return [
        f"{n}. {lead.title}, {lead.date}{page}; url={lead.url}",
        *(f"   - {s.text}" for s in lead.snippets),
    ]


def _journals(corpus: SearchStep) -> list[str]:
    """What our own index of the journals gave, for the model to start from."""
    if not corpus.ran:
        return [f"Our index of the journals: {corpus.why_not}."]
    if not corpus.page_leads:
        return ["Our index of the journals has no page, in what it holds, that mentions them."]
    return [
        PAGE_LEADS,
        *(line for n, lead in enumerate(corpus.page_leads, 1) for line in _page_lead(n, lead)),
    ]


def start_message(
    section: Section, terms: SearchTerms, corpus: SearchStep, sources: list[Source]
) -> str:
    """`sources` are the ones web search reaches; none: it is off for this run."""
    places = ", ".join(
        f"{p} (given by a person)" if p in section.places_given else p for p in section.places
    )
    places = places or "none given (low confidence: no places)"
    states = ", ".join(section.states) or "none given"
    window = f"{terms.window[0]}-{terms.window[1]}" if terms.window else "none given"
    lines = [
        "Section to cite:",
        f"- pipe {section.pipe_id}, section {section.section_id}",
        f"- places (in order along the line): {places}",
        f"- states: {states}",
        f"- name on the map (hint only): {section.name or 'none'}",
        f"- line type on the map (hint only): {section.line_type or 'none'}",
        f"- map year: {terms.map_year} (rule 7: never a build year)",
        f"- search window: {window}",
        "",
        f"Attributes to establish: {', '.join(section.attributes)}. Do not propose others.",
        "",
        *_journals(corpus),
        "",
        "Sources web_search reaches, and no others: "
        + ", ".join(f"{s.name} ({s.domain})" for s in sources)
        + ". The trade journals of the time are on Internet Archive."
        if sources
        else "There is no web_search in this run: read the page leads only.",
    ]
    if section.ruled_out:
        lines += [
            "",
            "Already ruled out by a person; never propose these values:",
            *(f"- {r.attribute}: {r.value}" for r in section.ruled_out),
        ]
    return "\n".join(lines)


JUDGE = """\
You review one proposed citation for a pipeline history database. Code has already \
checked that the quote is in the document and that the value appears in it. Your job is the \
part code cannot do: does the passage state this value about THIS pipeline section?

For a build year taken from the document's date, the passage must describe this line being \
laid, completed or put in operation at that time; a line that merely exists or \
operates does not support a build year.

Answer does_not_support when the value belongs to another line, segment or company \
mentioned in the same passage (e.g. a connecting line, a different pair of towns, \
another company's line that ends at one of this section's towns), or when the passage \
does not actually state it. Answer unclear only when the passage could fit this section \
but does not say enough to be sure. Otherwise answer supports. Map names and types are \
hints and are not evidence either way."""


def judge_input(
    section: Section,
    attribute: str,
    value: str,
    quote: str,
    context: str,
    issue_date: str,
    checks: str,
) -> str:
    return "\n".join(
        [
            "Section:",
            f"- places along the line: {', '.join(section.places) or 'none given'}",
            f"- states: {', '.join(section.states) or 'none given'}",
            f"- name on the map (hint): {section.name or 'none'}",
            "",
            f"Claim: {attribute} = {value}",
            f"Document date: {issue_date}",
            f"Code checks: {checks}",
            f"Quote: {quote}",
            "",
            f"Surrounding text (headline and paragraph): {context}",
        ]
    )
