"""The review's findings on the grounding check, one test each."""

import copy
import json

import pytest
from pydantic import ValidationError

from evals.world import FakeStore, load_world
from src.agent.graph import build_graph
from src.answer.grounding import fact_problems, own_words_problems, problems_of, reads_from
from src.answer.render import Read, render
from src.answer.schemas import Draft
from src.tools.handles import Handles
from tests.support import bound_tools, scripted, studio_message


@pytest.fixture
def world():
    return load_world("small")


def read_of(world, *codes):
    tool = bound_tools(FakeStore(world).client(), Handles())[0]
    artifacts = [
        tool.invoke(
            {
                "type": "tool_call",
                "name": "read_feature",
                "args": {"feature_id": world["codes"][c]},
                "id": c,
            }
        ).artifact
        for c in codes
    ]
    return reads_from(artifacts)


def claim(world, code, attribute, status="accepted"):
    feature = world["features"][world["codes"][code]]
    return next(
        c["id"]
        for c in feature["claims"]
        if c["attribute_key"] == attribute and c["status"] == status
    )


def statement(kind="fact", text="", refs=(), attribute=None):
    return {"kind": kind, "text": text, "refs": list(refs), "attribute": attribute}


def check(world, read, *statements):
    draft = Draft.model_validate({"statements": list(statements)})
    return problems_of(draft, render(draft, read), read)


def test_a_reading_cannot_be_drafted_until_its_check_exists():
    # help can be drafted now: code writes its text from its topic (test_contract.py).
    with pytest.raises(ValidationError):
        Draft.model_validate(
            {"statements": [statement("reading", "It was abandoned after the war.")]}
        )


def test_a_fact_with_no_value_slot_is_blocked(world):
    read = read_of(world, "s02")
    ref = {"key": "c1", "type": "claim", "id": claim(world, "s02", "route")}
    assert any(
        "{c1.value}" in p
        for p in check(world, read, statement(text="Yes, it was owned by them.", refs=[ref]))
    )


def test_a_claims_value_cannot_be_given_as_another_attribute(world):
    read = read_of(world, "s02")
    ref = {"key": "c1", "type": "claim", "id": claim(world, "s02", "diameter")}
    problems = check(world, read, statement(text="The owner is {c1.value}.", refs=[ref]))
    assert any("speak of the owner" in p for p in problems)


def test_a_proposal_stated_as_known_is_blocked_and_said_as_one_passes(world):
    read = read_of(world, "s03")
    ref = {"key": "c1", "type": "claim", "id": claim(world, "s03", "owner", "candidate")}
    assert any(
        "proposal" in p
        for p in check(world, read, statement(text="The owner is {c1.value}.", refs=[ref]))
    )
    assert (
        check(world, read, statement(text="The owner {c1.value} is {c1.status}.", refs=[ref])) == []
    )
    assert (
        check(world, read, statement(text="A tool proposed {c1.value} as the owner.", refs=[ref]))
        == []
    )


def test_every_claim_named_must_be_used(world):
    read = read_of(world, "s02")
    refs = [
        {"key": "c1", "type": "claim", "id": claim(world, "s02", "owner")},
        {"key": "c2", "type": "claim", "id": claim(world, "s02", "diameter")},
    ]
    assert any(
        "c2 is in refs" in p
        for p in check(world, read, statement(text="The owner is {c1.value}.", refs=refs))
    )


@pytest.mark.parametrize(
    "text",
    [
        "Acme owned it, {c1.value}.",  # a name opening a sentence
        "ACME owns {c1.value}.",  # capitals
        "It was laid in nineteen thirty-eight, {c1.value}.",  # a date in words
        "Did Northern Natural own it? {c1.value}.",  # a name from the question is still a name
    ],
)
def test_names_and_numbers_in_the_models_own_words_are_caught(text):
    draft = Draft.model_validate({"statements": [statement(text=text)]})
    assert own_words_problems(draft)


@pytest.mark.parametrize(
    "text",
    [
        "No town has been named yet. Please give the name of a place or town.",
        "Tell me the name of a town.",
        "A pie would be one slice. Bars show it instead.",
        "- Tell me the name of a town.",
        "Next: Please give the name of a town.",
    ],
)
def test_ordinary_openers_pass_grounding(world, text):
    assert check(world, Read(), statement("answer", text)) == []


@pytest.mark.parametrize(
    ("text", "name"),
    [
        ("The town is Brindlewick.", "Brindlewick"),
        ("Brindlewick is the town.", "Brindlewick"),
        ("Bars show the values for Bars.", "Bars"),
    ],
)
def test_unread_names_fail_grounding(world, text, name):
    assert check(world, Read(), statement("answer", text)) == [
        f"statement 1: the name {name!r} is in nothing that was read"
    ]


def test_an_unknown_must_bring_the_pipelines_value_it_read(world):
    read = read_of(world, "s06", "l01")
    unknown = statement(
        "unknown", "", [{"key": "f1", "type": "feature", "id": world["codes"]["s06"]}], "owner"
    )
    assert any("pipeline's" in p for p in check(world, read, unknown))
    pipeline = statement(
        text="Its pipeline has an owner: {c1.value}.",
        refs=[{"key": "c1", "type": "claim", "id": claim(world, "l01", "owner")}],
    )
    assert check(world, read, unknown, pipeline) == []


def test_an_unknown_must_bring_the_proposal_it_read(world):
    read = read_of(world, "s03")
    unknown = statement(
        "unknown", "", [{"key": "f1", "type": "feature", "id": world["codes"]["s03"]}], "owner"
    )
    assert any("add a fact for each" in p for p in check(world, read, unknown))


def ask(world, model, question, store=None):

    graph = build_graph(store=(store or FakeStore(world)).client(), model=model)
    return graph.invoke({"messages": [studio_message("hi", question, id="q")]})


def test_a_retry_can_replace_an_unread_name_with_a_plain_request(world):
    text = "Tell me the name of a town."
    model = scripted(
        {"statements": [statement("answer", "The town is Brindlewick.")]},
        {"statements": [statement("answer", text)]},
    )
    out = ask(world, model, {"words": "Which town is the section near?"})
    assert out["answer"]["statements"][0]["text"] == text


def test_an_attached_id_in_capitals_is_the_same_section(world):
    s01 = world["codes"]["s01"]
    model = scripted(
        [("read_feature", {"feature_id": s01})],
        {"statements": [statement("unknown", "", [], "owner")]},
    )
    out = ask(
        world, model, {"words": "Who owns it?", "about": [{"kind": "section", "id": s01.upper()}]}
    )
    assert out["answer"]["statements"][0]["refs"][0]["id"] == s01


def test_a_merged_trace_that_is_gone_does_not_make_the_section_gone(world):
    broken = copy.deepcopy(world)
    del broken["features"][world["codes"]["d13"]]
    tool = bound_tools(FakeStore(broken).client(), Handles())[0]
    shown = tool.invoke(
        {
            "type": "tool_call",
            "name": "read_feature",
            "args": {"feature_id": world["codes"]["s13"]},
            "id": "x",
        }
    )
    assert "could_not_read" in shown.content and "not_found" not in shown.artifact


def test_a_handle_in_lower_case_is_still_the_claim():
    handles = Handles()
    handle = handles.of("11111111-1111-4111-8111-111111111111")
    assert handles.resolve(handle.lower()) == "11111111-1111-4111-8111-111111111111"


def test_fact_problems_ignore_unknowns_and_fixed_lines(world):
    draft = Draft.model_validate({"statements": [statement("unknown", "", [], "owner")]})
    assert fact_problems(draft, read_of(world, "s01")) == []


def test_a_citation_request_is_written_by_code_and_carries_what_store_would_be_sent(world):
    read = read_of(world, "s02")
    s02 = world["codes"]["s02"]
    draft = Draft.model_validate(
        {
            "statements": [
                statement(
                    "citation_request",
                    "I found three new sources!",
                    [{"key": "f1", "type": "feature", "id": s02}],
                    "operator",
                )
            ]
        }
    )
    answer = render(draft, read)
    request = answer.statements[0]
    assert request.text == (
        "I cannot look for new sources yet. This is what I would ask for: a source for the "
        "operator of Sampletown lateral."
    )
    assert request.request.model_dump() == {
        "feature_id": s02,
        "attribute_keys": ["operator"],
        "priority": "interactive",
        "hints": [],
    }
    assert problems_of(draft, answer, read) == []


def test_a_citation_request_for_something_not_read_is_blocked(world):
    read = read_of(world, "s02")
    draft = Draft.model_validate(
        {
            "statements": [
                statement(
                    "citation_request",
                    "",
                    [{"key": "f1", "type": "feature", "id": world["codes"]["s01"]}],
                    "owner",
                )
            ]
        }
    )
    from src.answer.render import Unfillable

    with pytest.raises(Unfillable):
        render(draft, read)


def test_a_proposal_always_says_what_it_rests_on(world):
    """Seen in Studio: "A tool proposed 12 in as the diameter" with no word of its source.
    The source travels on the claim's reference; Studio shows it beside the statement,
    and the plain text of the answer keeps it."""
    from src.answer.render import as_text

    read = read_of(world, "s03")
    cid = claim(world, "s03", "owner", "candidate")
    ref = {"key": "c1", "type": "claim", "id": cid}
    draft = Draft.model_validate(
        {"statements": [statement(text="A tool proposed {c1.value} as the owner.", refs=[ref])]}
    )
    answer = render(draft, read)
    source = read.claims[cid]["citations"][0]["source_title"]
    assert answer.statements[0].refs[0].source.startswith(source)
    assert source not in answer.statements[0].text  # said once, beside it
    assert source in as_text(answer)
    # A claim with no citation carries none, and Studio says so.
    bare = copy.deepcopy(read)
    bare.claims[cid]["citations"] = []
    assert render(draft, bare).statements[0].refs[0].source is None


def test_two_values_in_one_sentence_each_carry_their_own_source(world):
    read = read_of(world, "s02")
    refs = [
        {"key": "c1", "type": "claim", "id": claim(world, "s02", "owner")},
        {"key": "c2", "type": "claim", "id": claim(world, "s02", "diameter")},
    ]
    draft = Draft.model_validate(
        {"statements": [statement(text="Owner {c1.value}, diameter {c2.value}.", refs=refs)]}
    )
    shown = render(draft, read).statements[0]
    assert [r.source for r in shown.refs] == [
        "Example Gazette, vol. 32 no. 3, p. 41",
        "Example Gazette, vol. 32 no. 3, p. 41",
    ]


def test_a_sentence_about_what_a_claim_rests_on_is_a_fact(world):
    read = read_of(world, "s02")
    ref = {"key": "c1", "type": "claim", "id": claim(world, "s02", "owner")}
    draft = Draft.model_validate(
        {
            "statements": [
                statement(text="It rests on {c1.source}, {c1.locator}: {c1.quote}", refs=[ref])
            ]
        }
    )
    assert problems_of(draft, render(draft, read), read) == []


def _on(world, network):
    if network == "gas":
        return world
    text = json.dumps(world).replace('"network": "gas"', f'"network": "{network}"')
    return json.loads(text.replace('"attribute_key": "diameter"', '"attribute_key": "voltage"'))


@pytest.mark.parametrize(
    ("network", "text", "spoken"),
    [
        ("gas", "The voltage is {c1.value}.", "voltage"),
        ("electric", "The diameter is {c1.value}.", "diameter"),
        ("electric", "The voltage is {c1.value}.", None),
        ("gas", "The diameter is {c1.value}.", None),
    ],
)
def test_a_size_is_said_by_its_own_networks_word(world, network, text, spoken):
    world = _on(world, network)
    read = read_of(world, "s02")
    size = "diameter" if network == "gas" else "voltage"
    ref = {"key": "c1", "type": "claim", "id": claim(world, "s02", size)}
    problems = check(world, read, statement(text=text, refs=[ref]))
    flagged = [p for p in problems if "speak of the" in p]
    assert flagged == (
        []
        if spoken is None
        else [
            f"statement 1: the words speak of the {spoken}, but no claim in refs is about the {spoken}"
        ]
    )


@pytest.mark.parametrize(
    ("network", "text", "unknown"),
    [
        ("electric", "It has no known voltage.", "voltage"),
        ("electric", "Its voltage is unknown.", "voltage"),
        ("gas", "It has no known diameter.", "diameter"),
        ("gas", "It has no known voltage.", None),
    ],
)
def test_a_fact_read_is_never_said_unknown_in_any_network(world, network, text, unknown):
    world = _on(world, network)
    read = read_of(world, "s02")
    read.asked_about = [world["codes"]["s02"]]
    problems = check(world, read, statement(kind="answer", text=text))
    said = [p for p in problems if "it is not unknown" in p]
    assert said == (
        []
        if unknown is None
        else [f"statement 1: an accepted {unknown} was read; it is not unknown"]
    )


def test_a_networks_own_fact_name_is_not_a_name(world):
    draft = Draft.model_validate({"statements": [statement(text="Voltage is not known here.")]})
    assert own_words_problems(draft, "electric") == []
    assert any("Voltage" in p for p in own_words_problems(draft, "gas"))
