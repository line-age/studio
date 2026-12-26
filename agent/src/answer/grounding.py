"""The grounding check: is every statement of a rendered answer backed by what store
returned in this run? Code, not the prompt. An answer that fails is not shown.

The ledger is the tool results of this run, recorded when the tools ran: never messages,
summaries or files from an earlier turn.

What it can and cannot see. Values, dates, quotations, sources and ids reach an answer
only through slots that code fills, and statuses must be said. The model's own words
between slots are checked for numbers, quotations, ids, names, capitals and number
words. A plain lowercase phrase ("it was abandoned") is not caught here; that is what
the evals for background and memory (B5) are for.
"""

import re

from src.answer.render import (
    SLOT,
    Read,
    as_it,
    fixed_lines,
    holder,
    render_statement,
    sections_or_lines,
    writes_itself,
)
from src.answer.schemas import Answer, Draft, Statement
from src.clients import value_rules
from src.json_types import Json

_UUID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", re.IGNORECASE)
_QUOTE = re.compile(r"[\"“”‘’]|''")
_CAPITALISED = re.compile(r"\b[A-Z][A-Za-z]*\b")
_NUMBER_WORDS = re.compile(
    r"\b(three|four|five|six|seven|eight|nine|ten|eleven|twelve|\w+teen|twenty|thirty|"
    r"forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million)\b",
    re.IGNORECASE,
)
# The only capitalised words the model may write itself, anywhere in a sentence.
VOCABULARY = {
    "Store",
    "Studio",
    "Agent",
    "Unknown",
    "I",
    "A",
    "An",
    "The",
    "This",
    "That",
    "These",
    "Those",
    "It",
    "Its",
    "They",
    "Their",
    "One",
    "Two",
    "Both",
    "Each",
    "Another",
    "Neither",
    "No",
    "Nobody",
    "Someone",
    "Yes",
    "There",
    "Here",
    "And",
    "But",
    "Also",
    "Only",
    "So",
    "Of",
    "For",
    "In",
    "On",
    "From",
    "By",
    "With",
    "As",
    "According",
    "Earlier",
    "Later",
    "However",
    "Owner",
    "Operator",
    "Name",
    "Status",
    "Route",
    "Pipeline",
    "Section",
    "Source",
    "What",
    "Who",
    "When",
}
_OWNED = re.compile(r"\bown(s|ed|er|ers|ership)?\b", re.IGNORECASE)
_OPERATED = re.compile(r"\boperat(es|ed|or|ors|ion)\b", re.IGNORECASE)
_NAMED = re.compile(r"\b(called|named|name)\b", re.IGNORECASE)


def attribute_words() -> dict[str, re.Pattern[str]]:
    sized = {
        key: re.compile(rf"\b{re.escape(value_rules.fact_label(key))}\b", re.IGNORECASE)
        for key in value_rules.quantities(None)
    }
    return {"owner": _OWNED, "operator": _OPERATED, **sized, "name": _NAMED}


def _vocabulary(network: str | None) -> set[str]:
    return VOCABULARY | {value_rules.fact_label(k) for k in value_rules.stated_facts(network)}


FIXED = ("refusal", "failure", "greeting", "clarify", "not_implemented", "help")
# What the person asked earlier (R16): code's text, from the thread, never from store.
# Each is the whole answer; an earlier question asked again is answered after the check.
ASKED = ("asked_before", "asked_again")


# Words that turn a clue into a claim: two traced lines meeting do not prove the pipes
# joined, and when a map shows a line is never when it was built.
_NEVER_SAID = re.compile(
    r"\b(connected|connects|connecting|joined|joins|built|serves|served|supplies|supplied)\b",
    re.IGNORECASE,
)

# Words of the system, which a reviewer does not know (owner, 2026-11-22: nothing a
# person reads names store). In the model's own words they are rejected.
_INTERNAL = re.compile(
    r"\b(store|stores|stored|printing|printings|candidate|candidates|handle|part_of|"
    r"same_as|read_context|read_feature|traced as gone)\b",
    re.IGNORECASE,
)


def own_words_problems(draft: Draft, network: str | None = None) -> list[str]:
    """What the model wrote outside slots: no digit, quotation, id, name or number word."""
    problems: list[str] = []
    for n, statement in enumerate(draft.statements, 1):
        if statement.kind == "answer":
            continue  # written freely and checked whole, by prose.py
        if statement.kind in (
            *FIXED,
            "unknown",
            "citation_request",
            "lead",
            "finding",
            "edit_offer",
            "traced",
            *ASKED,
        ) or (writes_itself(statement)):
            continue  # code writes the whole sentence
        # A worked-out fact with no text is code's sentence: it has no own words to check.
        own = SLOT.sub(" ", statement.text)
        for word in _NEVER_SAID.findall(own):
            problems.append(
                f"statement {n}: {word.lower()!r} in your own words; lines drawn touching do "
                "not prove pipes joined, and a map date is never a build date"
            )
        for word in dict.fromkeys(w.lower() for w in _INTERNAL.findall(own)):
            problems.append(
                f"statement {n}: {word!r} is a word of the system, not the reviewer's; say "
                '"the data", "no source says", "map", "proposed, not decided yet"'
            )
        if re.search(r"\d", own):
            problems.append(f"statement {n}: a number in your own words; use a slot")
        if _NUMBER_WORDS.search(own):
            problems.append(f"statement {n}: a number in words; use a slot")
        if _QUOTE.search(own):
            problems.append(f"statement {n}: a quotation in your own words; use {{c1.quote}}")
        if _UUID.search(own):
            problems.append(f"statement {n}: an id written in the text; put it in refs")
        names = [w for w in _CAPITALISED.findall(own) if w not in _vocabulary(network)]
        if names:
            problems.append(
                f"statement {n}: a name or capitalised word in your own words "
                f"({', '.join(dict.fromkeys(names))}); a name enters only through a slot"
            )
    return problems


def _slots(text: str) -> list[tuple[str, str]]:
    return [(m.group(1), m.group(2)) for m in SLOT.finditer(text)]


def fact_problems(draft: Draft, read: Read) -> list[str]:
    """A fact says what its claims hold: a value through a slot, every claim it names
    used, its status said, and no other attribute named in its words."""
    problems: list[str] = []
    for n, statement in enumerate(draft.statements, 1):
        if statement.kind != "fact" or writes_itself(statement):
            continue
        slots = _slots(statement.text)
        claims = {r.key: read.claims.get(r.id) for r in statement.refs if r.type == "claim"}
        around = [
            key
            for key, claim in claims.items()
            if claim
            and holder(claim["feature_id"], read) in read.context_only
            # A pipeline's own claims are reported as the pipeline's: allowed.
            and read.features[holder(claim["feature_id"], read)].get("kind") != "line"
        ]
        if around:
            problems.append(
                f"statement {n}: {', '.join(around)} is a claim of a section around it, not "
                "of this one; leave the text empty so code says whose it is, or use a lead"
            )
        # A fact says what a claim holds ({c1.value}) or what it rests on ({c1.source},
        # {c1.quote}): both are filled from store.
        if not any(field in ("value", "source", "quote") for _, field in slots):
            problems.append(
                f"statement {n}: a fact states a value through {{c1.value}}, or its source "
                "through {c1.source}"
            )
        used = {key for key, _ in slots}
        for key in claims:
            if key not in used:
                problems.append(f"statement {n}: {key} is in refs but no slot uses it")
        own = SLOT.sub(" ", statement.text).lower()
        for key, claim in claims.items():
            if claim is None:
                continue
            said = (key, "status") in slots
            if claim["status"] == "candidate" and not (said or "propos" in own):
                problems.append(
                    f"statement {n}: {key} is a proposal; say so, or use {{{key}.status}}"
                )
            if claim["status"] == "rejected" and not (said or "reject" in own):
                problems.append(
                    f"statement {n}: {key} was rejected; say so, or use {{{key}.status}}"
                )
        attributes = {c["attribute_key"] for c in claims.values() if c}
        for attribute, words in attribute_words().items():
            if words.search(own) and attributes and attribute not in attributes:
                problems.append(
                    f"statement {n}: the words speak of the {attribute}, but no claim in "
                    f"refs is about the {attribute}"
                )
    return problems


def _related(read: Read, feature_id: str, attribute: str) -> list[str]:
    """Every claim read in this run that bears on whether `feature_id` has `attribute`:
    its own and its merged traces' of any status, and its pipeline's, if read."""
    pipelines = [
        link["to_feature_id"]
        for link in read.links.values()
        if link["from_feature_id"] == feature_id
        and link["relation"] == "part_of"
        and link["status"] == "confirmed"
    ]
    holders = (feature_id, *read.scope.get(feature_id, []), *pipelines)
    return [
        cid
        for cid, claim in read.claims.items()
        if claim["feature_id"] in holders and claim["attribute_key"] == attribute
    ]


def answer_problems(answer: Answer, read: Read) -> list[str]:
    """What the rendered answer says that this run's reads do not back."""
    problems: list[str] = []
    fixed = [s for s in answer.statements if s.kind in FIXED]
    if fixed and len(answer.statements) > 1:
        problems.append(
            f"a {fixed[0].kind} statement must be the whole answer; leave it out or answer "
            "with it alone"
        )
    asked = [s for s in answer.statements if s.kind in ASKED]
    if asked and len(answer.statements) > 1:
        problems.append(
            f"an {asked[0].kind} statement must be the whole answer; code answers an "
            "earlier question asked again"
        )
    cited = {r.id for s in answer.statements for r in s.refs if r.type == "claim"}
    for n, statement in enumerate(answer.statements, 1):
        kind, refs = statement.kind, statement.refs
        if kind in ASKED:
            continue  # code wrote it from the thread, with no refs
        if kind in FIXED:
            fixed = (
                *fixed_lines(read.on_screen).values(),
                sections_or_lines(read.on_screen),
            )
            if statement.text not in fixed or refs:
                problems.append(f"statement {n}: a fixed line was changed")
            continue
        if kind == "finding":
            # Not read from store in this run: the thread's findings vouch for it.
            problems += finding_problems(n, statement, read)
            continue
        for ref in refs:
            if ref.type == "claim":
                claim = read.claims.get(ref.id)
                if claim is None or claim["status"] != ref.status:
                    problems.append(f"statement {n}: claim {ref.id} was not read in this run")
            elif ref.type == "feature" and ref.id not in read.features:
                problems.append(f"statement {n}: feature {ref.id} was not read in this run")
        if kind == "citation_request":
            features = [r.id for r in refs if r.type == "feature"]
            if not features or features[0] not in read.features or not statement.request:
                problems.append(f"statement {n}: a citation request names a feature you read")
            elif read.features[features[0]].get("kind") not in ("section", "line"):
                problems.append(f"statement {n}: citations are asked for a section or a pipeline")
            elif read.known_from_a_text(features[0], statement.attribute or ""):
                # R14: never ask for what is already claimed.
                problems.append(
                    f"statement {n}: store already holds an accepted {statement.attribute} "
                    "there; do not ask for it, say what store holds instead"
                )
        if kind == "fact" and not any(r.type in ("claim", "link") for r in refs):
            problems.append(f"statement {n}: a fact must name the claim it rests on")
        if kind == "unknown":
            features = [r.id for r in refs if r.type == "feature"]
            if not features or not statement.attribute:
                problems.append(
                    f"statement {n}: an unknown names the feature it read and the attribute"
                )
            for fid in features:
                attribute = statement.attribute or ""
                held = read.accepted(fid, attribute)
                if held:
                    problems.append(
                        f"statement {n}: store does hold an accepted {attribute} for this "
                        f"feature (claim {held[0]})"
                    )
                left_out = [c for c in _related(read, fid, attribute) if c not in cited]
                if left_out and not held:
                    problems.append(
                        f"statement {n}: you read {len(left_out)} other {attribute} claim(s) "
                        "(a proposal, a rejected value or the pipeline's); add a fact for each"
                    )
    return problems


def finding_problems(n: int, statement: Statement, read: Read) -> list[str]:
    """A finding shown again is exactly the one cite found: same passage, same sentence."""
    from src.answer.finding import finding_statement

    record = read.findings.get(statement.finding.handle) if statement.finding else None
    if record is None:
        return [f"statement {n}: a finding is one cite found in this chat, by its F handle"]
    names = {r.id: r.label for r in statement.refs if r.label}
    expected = finding_statement(record, read, names)
    if statement.finding != expected.finding or statement.text != expected.text:
        return [f"statement {n}: a finding is its handle's sentence and passage, unchanged"]
    return []


def worked_out_problems(draft: Draft, answer: Answer, read: Read) -> list[str]:
    """A worked-out fact or a lead says exactly what its own handle holds, nothing else."""
    problems: list[str] = []
    # render makes one statement for each drafted one, so the two are always as long.
    pairs = zip(draft.statements, answer.statements, strict=False)
    for n, (wrote, shown) in enumerate(pairs, 1):
        if wrote.kind not in ("worked_out", "lead"):
            continue
        pool = read.worked if wrote.kind == "worked_out" else read.leads
        handles = [r.id.strip().upper() for r in wrote.refs if r.type == wrote.kind]
        if wrote.kind == "worked_out" and wrote.text.strip():
            # The model's own sentence: every W handle read in this run, a value of one
            # in it, and nothing but what render makes of it.
            slots = {key for key, _ in _slots(wrote.text)}
            keys = {r.key for r in wrote.refs if r.type == "worked_out"}
            if not handles or any(h not in pool for h in handles) or not (slots & keys):
                problems.append(
                    f"statement {n}: a worked-out sentence states a value of a W handle "
                    "through a slot, such as {w1.km}"
                )
            elif shown.text != render_statement(wrote, read).text:
                problems.append(f"statement {n}: a worked-out sentence was changed")
            # Towns are today's, found near the drawn line: the sentence must say so.
            own = SLOT.sub(" ", wrote.text).lower()
            if any(f == "towns" for _, f in _slots(wrote.text)) and not re.search(
                r"\b(today|today's)\b", own
            ):
                problems.append(
                    f"statement {n}: say the towns are today's (\"near today's towns "
                    '{w1.towns}"): they are not places a source names'
                )
            continue
        match handles:
            case [handle]:
                item = pool.get(handle)
            case _:
                item = None
        if item is None or shown.text not in (item["text"], as_it(item["text"], read)):
            what = "a worked-out fact" if wrote.kind == "worked_out" else "a lead"
            problems.append(f"statement {n}: {what} is its handle's sentence, unchanged")
    return problems


def _prose_problems(draft: Draft, read: Read) -> list[str]:
    from src.answer import prose

    return [
        problem
        for n, statement in enumerate(draft.statements, 1)
        if statement.kind == "answer"
        for problem in prose.problems(statement.text, read, n)
    ]


def problems_of(draft: Draft, answer: Answer, read: Read) -> list[str]:
    return (
        _prose_problems(draft, read)
        + own_words_problems(draft, read.network)
        + fact_problems(draft, read)
        + answer_problems(answer, read)
        + worked_out_problems(draft, answer, read)
    )


def reads_from(artifacts: list[Json]) -> Read:
    read = Read()
    for artifact in artifacts:
        for feature in artifact.get("features", []):
            read.feature(feature)
            read.context_only.discard(feature["id"])  # read in its own right
        # Read for context: known, but never counted as the section's own.
        for feature in artifact.get("context_features", []):
            if feature["id"] not in read.features:
                read.feature(feature)
                read.context_only.add(feature["id"])
        for item in artifact.get("worked_out", []):
            read.worked[item["handle"]] = item
        for item in artifact.get("leads", []):
            read.leads[item["handle"]] = item
        merged = artifact.get("features", [])[1:]
        if merged:
            read.merge(artifact["features"][0]["id"], [m["id"] for m in merged])
    return read
