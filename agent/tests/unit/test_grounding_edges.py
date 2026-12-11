"""The grounding check (grounding.py) at its edges: what each rule does exactly where
test_grounding.py shows the common case. Written from the mutants cosmic-ray made that
no test told apart (the checks plan, R13)."""

import pytest

from evals.world import load_world
from src.answer import grounding
from src.answer.finding import finding_statement
from src.answer.grounding import (
    answer_problems,
    fact_problems,
    finding_problems,
    own_words_problems,
    reads_from,
    worked_out_problems,
)
from src.answer.render import FIXED_LINES, Read, render
from src.answer.schemas import Answer, CitationRequest, Draft, Ref, Statement
from tests.unit.test_grounding import claim, read_of, statement
from tests.unit.test_leads import context_of


@pytest.fixture
def world():
    return load_world("small")


def draft(*statements):
    return Draft.model_validate({"statements": list(statements)})


def answer(*statements):
    return Answer(statements=list(statements))


# A small read by hand: one section with two accepted owners and a proposed diameter,
# one pipeline it is confirmed in, and a section read only for context.


def _claim(cid, feature_attribute, status="accepted"):
    return {
        "id": cid,
        "attribute_key": feature_attribute,
        "value_text": f"value {cid}",
        "status": status,
        "citations": [],
    }


def _link(lid, frm, to, relation="part_of", status="confirmed"):
    return {
        "id": lid,
        "relation": relation,
        "status": status,
        "from_feature_id": frm,
        "to_feature_id": to,
    }


def small_read(links=()):
    read = Read()
    read.feature(
        {
            "id": "sec",
            "kind": "section",
            "label": "Here",
            "claims": [_claim("o1", "owner"), _claim("o2", "owner")],
            "links": list(links),
        }
    )
    read.feature(
        {"id": "line", "kind": "line", "label": "Main", "claims": [_claim("lo", "operator")]}
    )
    read.feature({"id": "trace", "kind": "trace", "label": None, "claims": []})
    return read


def unknown(fid, attribute):
    return Statement(
        kind="unknown",
        text="No source says.",
        refs=[Ref(type="feature", id=fid)] if fid else [],
        attribute=attribute,
    )


# The model's own words.


def test_each_statement_is_checked_after_ones_code_writes(world):
    bad = statement(text="Acme owned it, {c1.value}.")
    for first in (
        statement("answer", "It is a pipe."),
        statement("unknown", "", [], "owner"),
        statement("worked_out", "", [{"key": "w1", "type": "worked_out", "id": "W1"}]),
    ):
        problems = own_words_problems(draft(first, bad))
        assert any(p.startswith("statement 2: a name") for p in problems), first


def test_a_worked_out_sentence_of_the_models_own_is_checked():
    sentence = statement(
        "worked_out", "Acme runs it, {w1.km}.", [{"key": "w1", "type": "worked_out", "id": "W1"}]
    )
    assert any("Acme" in p for p in own_words_problems(draft(sentence)))


def test_a_clue_said_as_a_claim_is_caught_once_per_word():
    problems = own_words_problems(draft(statement(text="It joined {c1.value} and connected.")))
    said = [p.split(";")[0] for p in problems if "lines drawn touching" in p]
    assert said == [
        "statement 1: 'joined' in your own words",
        "statement 1: 'connected' in your own words",
    ]


def test_a_word_of_the_system_is_caught_once_however_often_it_is_said():
    problems = own_words_problems(draft(statement(text="The store says {c1.value}, store.")))
    said = [p.split(";")[0] for p in problems if "word of the system" in p]
    assert said == ["statement 1: 'store' is a word of the system, not the reviewer's"]


# A fact's claims.


def test_each_fact_is_checked_after_a_statement_that_is_not_one(world):
    read = read_of(world, "s02")
    ref = {"key": "c1", "type": "claim", "id": claim(world, "s02", "route")}
    problems = fact_problems(
        draft(statement("unknown", "", [], "owner"), statement(text="Yes, it.", refs=[ref])),
        read,
    )
    assert any(p.startswith("statement 2: a fact states a value") for p in problems)


def test_a_claim_of_a_section_around_it_is_not_this_ones_but_a_pipelines_is():
    read = Read()
    read.feature({"id": "near", "kind": "section", "claims": [_claim("n1", "owner")]})
    read.feature({"id": "line", "kind": "line", "claims": [_claim("l1", "owner")]})
    read.context_only |= {"near", "line"}

    def problems(cid):
        ref = {"key": "c1", "type": "claim", "id": cid}
        return fact_problems(draft(statement(text="Owner {c1.value}.", refs=[ref])), read)

    assert any("a section around it" in p for p in problems("n1"))
    assert not any("a section around it" in p for p in problems("l1"))


@pytest.mark.parametrize(
    ("text", "blocked"),
    [
        ("The owner was {c1.value}.", True),
        ("The owner {c1.value} is {c1.status}.", False),
        ("The owner {c1.value} was rejected.", False),
    ],
)
def test_a_rejected_value_must_be_said_to_be_one(text, blocked):
    read = Read()
    read.feature({"id": "sec", "kind": "section", "claims": [_claim("r1", "owner", "rejected")]})
    ref = {"key": "c1", "type": "claim", "id": "r1"}
    problems = fact_problems(draft(statement(text=text, refs=[ref])), read)
    assert any("was rejected; say so" in p for p in problems) is blocked


def test_a_claim_not_read_does_not_stop_the_check_of_the_next():
    read = Read()
    read.feature({"id": "sec", "kind": "section", "claims": [_claim("r1", "owner", "rejected")]})
    refs = [
        {"key": "c1", "type": "claim", "id": "gone"},
        {"key": "c2", "type": "claim", "id": "r1"},
    ]
    text = "The owner was {c2.value}, {c1.value}."
    problems = fact_problems(draft(statement(text=text, refs=refs)), read)
    assert any("c2 was rejected; say so" in p for p in problems)


# The rendered answer.


@pytest.mark.parametrize(
    ("kinds", "word"), [(("refusal", "greeting"), "a"), (("asked_before", "asked_again"), "an")]
)
def test_a_fixed_or_asked_statement_is_the_whole_answer(kinds, word):
    first, second = (Statement(kind=k, text=FIXED_LINES["unrelated"]) for k in kinds)
    alone = answer_problems(answer(first), Read())
    assert not any("whole answer" in p for p in alone)
    both = answer_problems(answer(first, second), Read())
    assert any(p.startswith(f"{word} {kinds[0]} statement must be the whole") for p in both)


def test_a_fixed_line_is_unchanged_and_carries_no_refs():
    line = FIXED_LINES["unrelated"]
    assert answer_problems(answer(Statement(kind="refusal", text=line)), Read()) == []
    changed = Statement(kind="refusal", text=line + " Sorry.")
    assert answer_problems(answer(changed), Read()) == ["statement 1: a fixed line was changed"]
    with_refs = Statement(kind="refusal", text=line, refs=[Ref(type="feature", id="sec")])
    assert answer_problems(answer(with_refs), Read()) == ["statement 1: a fixed line was changed"]


def test_statements_after_a_fixed_asked_or_found_one_are_still_checked():
    read = small_read()
    record = _finding_record()
    read.findings["F1"] = record
    shown = finding_statement(record, read, {})
    not_read = Statement(kind="fact", text="x", refs=[Ref(type="claim", id="gone")])
    for first in (
        Statement(kind="asked_before", text="You asked."),
        Statement(kind="refusal", text=FIXED_LINES["unrelated"]),
        shown,
    ):
        problems = answer_problems(answer(first, not_read), read)
        assert "statement 2: claim gone was not read in this run" in problems, first.kind


def test_a_claim_is_backed_only_if_read_with_the_status_shown():
    read = small_read()
    ok = Ref(type="claim", id="o1", status="accepted")
    assert answer_problems(answer(Statement(kind="fact", text="x", refs=[ok])), read) == []
    for ref in (Ref(type="claim", id="gone"), Ref(type="claim", id="o1", status="candidate")):
        problems = answer_problems(answer(Statement(kind="fact", text="x", refs=[ref])), read)
        assert problems == [f"statement 1: claim {ref.id} was not read in this run"]


def test_a_feature_is_backed_only_if_read_and_a_link_is_not_a_feature():
    read = small_read()
    link = Statement(kind="fact", text="x", refs=[Ref(type="link", id="not-a-feature")])
    assert answer_problems(answer(link), read) == []
    feature = Ref(type="feature", id="gone")
    problems = answer_problems(answer(Statement(kind="unknown", text="x", refs=[feature])), read)
    assert "statement 1: feature gone was not read in this run" in problems


def _request(*fids, attribute="diameter", request=True):
    return Statement(
        kind="citation_request",
        text="x",
        refs=[Ref(type="feature", id=f) for f in fids],
        attribute=attribute,
        request=CitationRequest(feature_id=fids[0], attribute_keys=[attribute])
        if request and fids
        else None,
    )


def test_a_citation_request_names_a_section_read_with_its_request():
    read = small_read()
    assert answer_problems(answer(_request("sec")), read) == []
    names = "statement 1: a citation request names a feature you read"
    assert names in answer_problems(answer(_request()), read)
    assert names in answer_problems(answer(_request("sec", request=False)), read)
    # The first feature named is the one asked about.
    assert names in answer_problems(answer(_request("gone", "sec")), read)


def test_a_citation_request_is_for_the_first_feature_named_and_only_a_section_or_line():
    read = small_read()
    assert answer_problems(answer(_request("sec", "trace")), read) == []
    assert answer_problems(answer(_request("line", attribute="owner")), read) == []
    assert answer_problems(answer(_request("trace", "sec")), read) == [
        "statement 1: citations are asked for a section or a pipeline"
    ]


def test_a_citation_request_never_asks_for_what_is_held():
    read = small_read()
    asked = "statement 1: store already holds an accepted owner there"
    assert any(
        p.startswith(asked)
        for p in answer_problems(answer(_request("sec", attribute="owner")), read)
    )
    # Asked of the first feature named: the line holds no owner.
    assert answer_problems(answer(_request("line", "sec", attribute="owner")), read) == []


def test_an_unknown_names_both_a_feature_and_an_attribute():
    read = small_read()
    said = "statement 1: an unknown names the feature it read and the attribute"
    assert said in answer_problems(answer(unknown("sec", None)), read)
    assert said in answer_problems(answer(unknown(None, "diameter")), read)
    assert said not in answer_problems(answer(unknown("sec", "diameter")), read)


def test_an_unknown_for_what_is_held_names_the_first_claim_held():
    problems = answer_problems(answer(unknown("sec", "owner")), small_read())
    assert problems == [
        "statement 1: store does hold an accepted owner for this feature (claim o1)"
    ]


@pytest.mark.parametrize(
    ("link", "brings_the_pipelines"),
    [
        (_link("k", "sec", "line"), True),
        (_link("k", "sec", "line", relation="same_as"), False),
        (_link("k", "sec", "line", status="proposed"), False),
        (_link("k", "other", "line"), False),
    ],
)
def test_an_unknown_brings_the_value_of_a_pipeline_it_is_confirmed_in(link, brings_the_pipelines):
    read = small_read([link])
    problems = answer_problems(answer(unknown("sec", "operator")), read)
    assert any("add a fact for each" in p for p in problems) is brings_the_pipelines


# A finding shown again.


def _finding_record():
    return {
        "finding": {
            "handle": "F1",
            "section_id": "sec",
            "attribute": "owner",
            "value": "Example Gas Co.",
            "date_words": "by 1931",
            "quote": "the line of the Example Gas Co.",
            "source": "Example Archive",
            "title": "Example Gazette",
            "url": "https://example.org/gazette",
            "confidence": 0.9,
        }
    }


def test_a_finding_is_its_handles_sentence_and_passage_unchanged():
    read = small_read()
    record = _finding_record()
    read.findings["F1"] = record
    shown = finding_statement(record, read, {})
    assert finding_problems(1, shown, read) == []
    unchanged = "statement 1: a finding is its handle's sentence and passage, unchanged"
    reworded = shown.model_copy(update={"text": shown.text + " Indeed."})
    assert finding_problems(1, reworded, read) == [unchanged]
    assert shown.finding is not None
    other = shown.finding.model_copy(update={"quote": "another passage"})
    assert finding_problems(1, shown.model_copy(update={"finding": other}), read) == [unchanged]
    assert finding_problems(1, shown.model_copy(update={"finding": None}), read) == [
        "statement 1: a finding is one cite found in this chat, by its F handle"
    ]


# A worked-out fact or a lead.


@pytest.fixture
def section(world):
    """Sampletown lateral's context: W6 its towns, W7 its length, L1 a lead."""
    return context_of(world, "s02")


def w(handle="W7", key="w1"):
    return {"key": key, "type": "worked_out", "id": handle}


def checked(read, *statements):
    wrote = draft(*statements)
    return worked_out_problems(wrote, render(wrote, read), read)


def test_a_worked_out_fact_or_a_lead_picked_by_its_handle_passes(section):
    assert checked(section, statement("worked_out", "", [w()])) == []
    assert (
        checked(section, statement("lead", "", [{"key": "l1", "type": "lead", "id": "L1"}])) == []
    )


def test_a_sentence_of_its_own_about_a_worked_out_fact_passes(section):
    assert checked(section, statement("worked_out", "It is about {w1.km} long.", [w()])) == []


def test_towns_are_said_to_be_todays(section):
    near = checked(section, statement("worked_out", "It runs near {w1.towns}.", [w("W6")]))
    assert any("say the towns are today's" in p for p in near)
    assert (
        checked(
            section, statement("worked_out", "It runs near today's towns {w1.towns}.", [w("W6")])
        )
        == []
    )


def _shown_as(read, wrote):
    """What render made of a good sentence, shown against a draft that is not one."""
    good = draft(statement("worked_out", "It is about {w1.km} long.", [w()]))
    return worked_out_problems(draft(wrote), render(good, read), read)


@pytest.mark.parametrize(
    "refs",
    [
        [{"key": "f1", "type": "feature", "id": "x"}],  # no W handle
        [w("W99")],  # a handle not read
    ],
)
def test_a_sentence_of_its_own_names_a_w_handle_read(section, refs):
    problems = _shown_as(section, statement("worked_out", "It is about {w1.km} long.", refs))
    assert any(
        p.startswith("statement 1: a worked-out sentence states a value of a W handle")
        for p in problems
    )


def test_a_sentence_whose_slot_is_not_a_w_handles_is_blocked(section):
    wrote = statement(
        "worked_out", "It is {f1.name}.", [w(), {"key": "f1", "type": "feature", "id": "x"}]
    )
    problems = _shown_as(section, wrote)
    assert any(p.startswith("statement 1: a worked-out sentence states a value") for p in problems)


def test_a_worked_out_sentence_changed_after_render_is_blocked(section):
    wrote = statement("worked_out", "It is about {w1.miles} long.", [w()])
    assert _shown_as(section, wrote) == ["statement 1: a worked-out sentence was changed"]


def test_a_lead_or_fact_after_a_sentence_of_its_own_is_still_checked(section):
    wrote = draft(
        statement("worked_out", "It is about {w1.km} long.", [w()]),
        statement("lead", "", [{"key": "l1", "type": "lead", "id": "L1"}]),
    )
    shown = render(wrote, section)
    changed = shown.statements[1].model_copy(update={"text": "Something else."})
    shown = answer(shown.statements[0], changed)
    assert worked_out_problems(wrote, shown, section) == [
        "statement 2: a lead is its handle's sentence, unchanged"
    ]


def test_a_picked_fact_names_exactly_one_handle_and_says_what_it_is(section):
    two = draft(statement("worked_out", "", [w(), w("W6", "w2")]))
    shown = render(draft(statement("worked_out", "", [w()])), section)
    assert worked_out_problems(two, shown, section) == [
        "statement 1: a worked-out fact is its handle's sentence, unchanged"
    ]
    none = draft(statement("lead", "", [{"key": "l1", "type": "lead", "id": "L9"}]))
    assert worked_out_problems(none, shown, section) == [
        "statement 1: a lead is its handle's sentence, unchanged"
    ]


def test_statements_that_are_neither_are_passed_over(section):
    wrote = draft(statement("unknown", "", [], "owner"), statement("lead", "", [w()]))
    shown = answer(Statement(kind="unknown", text="x"), Statement(kind="lead", text="x"))
    assert worked_out_problems(wrote, shown, section) == [
        "statement 2: a lead is its handle's sentence, unchanged"
    ]


# The model's own answer, by number.


def test_an_answer_in_the_models_words_is_checked_by_its_place():
    wrote = draft(statement("unknown", "", [], "owner"), statement("answer", "The store has it."))
    problems = grounding.problems_of(wrote, answer(), Read())
    assert "statement 2: 'store' is a word of the system, not the reviewer's" in problems


# What was read.


def test_reads_records_context_worked_out_leads_and_merged_traces():
    artifact = {
        "features": [{"id": "a"}, {"id": "b"}, {"id": "c"}],
        "context_features": [{"id": "near"}, {"id": "a"}],
        "worked_out": [{"handle": "W1", "text": "x"}],
        "leads": [{"handle": "L1", "text": "y"}],
    }
    read = reads_from([artifact])
    assert set(read.features) == {"a", "b", "c", "near"}
    assert read.context_only == {"near"}
    assert set(read.worked) == {"W1"} and set(read.leads) == {"L1"}
    assert read.scope == {"a": ["b", "c"]}
    assert reads_from([{"features": [{"id": "a"}]}]).scope == {}
