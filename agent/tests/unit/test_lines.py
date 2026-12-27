import json

import pytest

from evals.world import FakeStore, load_world
from src.answer.grounding import reads_from
from src.answer.lines import add_lines
from src.answer.render import BY_HAND, render
from src.answer.schemas import Answer, Draft, Ref, Statement
from src.config import ROOT
from tests.support import bound_tools

GAZETTE_32 = "Example Gazette, vol. 32 no. 3"
GAZETTE_38 = "Example Gazette, vol. 38 no. 11"
MAP = "Example Gazette pipeline map, {} printing"


@pytest.fixture(scope="module")
def world():
    return load_world("small")


def reading(world, *codes, attached=None):
    tools = bound_tools(FakeStore(world).client())
    artifacts = [tools[0].func(world["codes"][c])[1] for c in codes]
    artifacts += [tools[1].func(world["codes"][c])[1] for c in codes if c.startswith("s")]
    read = reads_from(artifacts)
    read.asked_about = [world["codes"][c] for c in (codes if attached is None else attached)]
    return read


def drawn(read, text):
    draft = Draft.model_validate({"statements": [{"kind": "answer", "text": text}]})
    answer = render(draft, read)
    unclear = add_lines(answer, read)
    return answer.statements[0], unclear


def marked(statement):
    around = {"value": "*{}*", "thing": "<{}>", "unknown": "?{}?", "proposed": "~{}~"}
    out = []
    for line in statement.lines:
        said = "- " if line.item else ""
        for piece in line.pieces:
            said += around.get(piece.kind, "{}").format(piece.text)
            said += "".join(f"[{statement.refs[n].source}]" for n in piece.sources)
        out.append(said)
    return "\n".join(out)


def plain(statement):
    return "\n".join(
        ("- " if line.item else "") + "".join(piece.text for piece in line.pieces)
        for line in statement.lines
    )


def test_one_fact_has_its_source_at_the_end_of_the_sentence(world):
    said, unclear = drawn(reading(world, "s02"), "Example Pipe Line Co. owns it, as of March 1932.")
    assert marked(said) == (
        f"*Example Pipe Line Co.* owns it, as of March 1932.[{GAZETTE_32}, p. 41]"
    )
    assert unclear == 0


def test_each_bullet_has_its_own_source(world):
    said, _ = drawn(
        reading(world, "s02", "l01", attached=["s02"]),
        "What is recorded:\n- Owner: Example Pipe Line Co., March 1932\n- Diameter: 20 in\n"
        "- Unknown: operator",
    )
    assert marked(said).split("\n") == [
        "What is recorded:",
        f"- Owner: *Example Pipe Line Co.*, March 1932[{GAZETTE_32}, p. 41]",
        f"- Diameter: *20 in*[{GAZETTE_32}, p. 41]",
        "- ?Unknown?: operator",
    ]


def test_a_comparison_cites_each_value_from_its_own_section(world):
    s07 = "section 9349612f"
    said, unclear = drawn(
        reading(world, "s02", "s07"),
        f"- Different: diameter, 20 in for Sampletown lateral and two values, 16 in and 20 in, for {s07}",
    )
    assert marked(said) == (
        f"- Different: diameter, *20 in*[{GAZETTE_32}, p. 41] for <Sampletown lateral> and two "
        f"values, *16 in*[{MAP.format(1938)}] and *20 in*[{GAZETTE_32}], for <{s07}>"
    )
    assert unclear == 0


def test_the_same_owner_of_two_sections_is_cited_from_the_one_that_is_named(world):
    near, far = "Section fcf4207a", "Section a7302236"
    read = reading(world, "s15", "s20", attached=[])
    for name, source in ((near, f"{GAZETTE_32}, p. 52"), (far, f"{GAZETTE_38}, p. 119")):
        said, _ = drawn(read, f"- {name}: owner Invented Natural Gas Corp.")
        assert marked(said) == f"- <{name}>: owner *Invented Natural Gas Corp.*[{source}]"


def test_a_bullet_under_a_lead_line_that_names_another_thing_is_not_clear(world):
    read = reading(world, "s15", "s20", attached=["s20"])
    lead = "The nearest is section fcf4207a. What is recorded:"
    said, unclear = drawn(read, f"{lead}\n- Owner: Invented Natural Gas Corp., 1932")
    assert marked(said).endswith("*Invented Natural Gas Corp.*, 1932")
    assert unclear == 1


NEAR = f"{GAZETTE_32}, p. 52"
SECOND, REJECTED = f"{GAZETTE_38}, p. 118", f"{GAZETTE_38}, p. 113"
OPERATOR = f"{GAZETTE_32}, p. 44"
OWN, PIPELINE = f"{GAZETTE_32}, p. 41", f"{GAZETTE_32}, p. 40"


@pytest.mark.parametrize(
    ("codes", "attached", "text", "cited"),
    [
        (["s15", "s20"], ["s20"], "Invented Natural Gas Corp. owns section fcf4207a.", [NEAR]),
        (
            ["s15", "s20"],
            ["s15", "s20"],
            "Invented Natural Gas Corp. owns section fcf4207a.",
            [NEAR],
        ),
        (
            ["s15", "s20"],
            ["s15", "s20"],
            "Section fcf4207a is near section a7302236 and is owned by Invented Natural Gas Corp.",
            [],
        ),
        (
            ["s15", "s20"],
            ["s15"],
            "It is near section a7302236. Its owner is Invented Natural Gas Corp.",
            [],
        ),
        (
            ["s02", "l01"],
            ["s02"],
            "It is not part of Example trunk line. Its owner is Example Pipe Line Co.",
            [],
        ),
        (
            ["s02", "s05"],
            ["s02"],
            "Its operator is unknown, but Example Pipe Line Co. owns it.",
            [OWN],
        ),
        (
            ["s02", "s05"],
            ["s02"],
            "No source names its operator. Example Pipe Line Co. owns it.",
            [OWN],
        ),
        (
            ["s02", "s05"],
            ["s02"],
            "It was operational by 1932, and Example Pipe Line Co. owns it.",
            [MAP.format(1932), OWN],
        ),
        (
            ["s02", "s15", "s20"],
            [],
            (
                "The diameter of Sampletown lateral is 20 in and one more owner is Invented Natural "
                "Gas Corp."
            ),
            [OWN],
        ),
        (["s02"], ["s02"], "Of these sections, 20 in Oklahoma were found.", []),
        (["s02"], ["s02"], 'There is no pipeline called "line" here.', []),
        (["s02"], ["s02"], "In March 1932 its owner was Example Pipe Line Co.", [OWN]),
        (["s05", "s01"], ["s01"], "The nearest section's owner is Example Pipe Line Co.", []),
        (
            ["s05", "s01"],
            ["s01"],
            "- Owner of the nearest section: Example Pipe Line Co., 1932",
            [],
        ),
        (
            ["s05", "s01"],
            ["s01"],
            "The nearest section with an owner is section aa16d282, Example Pipe Line Co.",
            [],
        ),
        (
            ["s05", "s01"],
            ["s05"],
            "- Section aa16d282: owned and operated by Example Pipe Line Co.",
            [],
        ),
        (["s05"], ["s05"], "Its operator is Example Pipe Line Co., 1932 to 1940.", [OPERATOR]),
        (
            ["s15", "s20"],
            ["s15"],
            "The nearest section is drawn touching it. Its owner is Invented Natural Gas Corp.",
            [],
        ),
        (
            ["s15", "s20"],
            ["s15"],
            "What is recorded of the nearest section:\n- Owner: Invented Natural Gas Corp.\n- Unknown: operator",
            [],
        ),
        (["s15", "s20"], ["s15"], "The closest section is owned by Invented Natural Gas Corp.", []),
        (
            ["s15", "s20"],
            ["s15"],
            "The section to the west is owned by Invented Natural Gas Corp.",
            [],
        ),
        (["s15", "s20"], ["s15"], "The later section is owned by Invented Natural Gas Corp.", []),
        (
            ["s15", "s20"],
            ["s15", "s20"],
            "The owner of the first is Invented Natural Gas Corp. and the second has Sample Gas Co. or Invented Natural Gas Corp.",
            [SECOND],
        ),
        (
            ["s15", "s18"],
            ["s18"],
            "The nearest section is owned by Invented Natural Gas Corp., 1938.",
            [],
        ),
        (
            ["s15", "s18"],
            ["s18"],
            "The nearest section is owned by Invented Natural Gas Corp., 1932.",
            [NEAR],
        ),
        (["s15", "s18"], ["s18"], "Invented Natural Gas Corp. operates the nearest section.", []),
        (["s05", "s01"], ["s01"], "Example Pipe Line Co. owns the nearest section.", []),
        (
            ["s15", "s18"],
            ["s18"],
            "Invented Natural Gas Corp. is proposed as the owner of the nearest section.",
            [],
        ),
        (
            ["s04", "s01"],
            ["s01"],
            "Sample Gas Co. is proposed for the nearest section, a value rejected before.",
            [REJECTED],
        ),
        (
            ["s15", "s20"],
            ["s15"],
            "The neighbour of section a7302236 is owned by Invented Natural Gas Corp.",
            [],
        ),
        (
            ["s15", "s20"],
            ["s15"],
            "- Section fcf4207a: drawn touching a section owned by Invented Natural Gas Corp.",
            [],
        ),
        (["s03", "s20"], ["s03", "s20"], "- Owner: Sample Gas Co., proposed, not decided yet", []),
        (
            ["s20", "s03", "s04", "s05"],
            ["s20"],
            "- Owner: Sample Gas Co., 1938, also proposed for section 7228cfbd",
            [],
        ),
        (
            ["s20", "s03", "s04", "s05"],
            ["s20"],
            "Sample Gas Co. owns it, and is proposed as the owner of section 7228cfbd.",
            [],
        ),
        (
            ["s20", "s03", "s04", "s05"],
            ["s20"],
            "- Owner: Sample Gas Co., 1938, but rejected for section fbfca50c",
            [],
        ),
        (
            ["s15", "s20"],
            ["s15"],
            "- Owner: Invented Natural Gas Corp., the same as section a7302236 in 1938",
            [],
        ),
        (
            ["s15", "s20"],
            ["s15", "s20"],
            "Section fcf4207a, drawn touching section a7302236 on the 1938 map, is owned by Invented Natural Gas Corp.",
            [],
        ),
        (
            ["s15", "s20"],
            ["s15", "s20"],
            "Invented Natural Gas Corp. owns section fcf4207a and section a7302236 has sources that disagree.",
            [],
        ),
        (["s15", "s20"], ["s15"], "The nearest section is owned by Invented Natural Gas Corp.", []),
        (
            ["s15", "s20"],
            ["s15"],
            "Yes, one section drawn touching it has the owner Invented Natural Gas Corp., 1938.",
            [],
        ),
        (["s15", "s20"], ["s15"], "Its owner is Invented Natural Gas Corp., 1938.", []),
        (["s15", "s20"], ["s15"], "Its owner is Invented Natural Gas Corp., 1932.", [NEAR]),
        (
            ["s15", "s20"],
            ["s15"],
            "Section a7302236 touches a section owned by Invented Natural Gas Corp.",
            [],
        ),
        (
            ["s15", "s20"],
            ["s15", "s20"],
            "- Section fcf4207a: near section a7302236, whose owner is Invented Natural Gas Corp.",
            [],
        ),
        (["s02"], ["s02"], "There are 20 in total.", []),
        (
            ["s15", "s20"],
            ["s15"],
            "- Owner: Invented Natural Gas Corp., the same as section a7302236",
            [],
        ),
        (
            ["s15", "s20"],
            ["s15"],
            "Yes, both this section and section a7302236 are owned by Invented Natural Gas Corp.",
            [],
        ),
        (
            ["s15", "s20"],
            ["s15"],
            "The nearest is section a7302236, and the owner is Invented Natural Gas Corp.",
            [],
        ),
        (
            ["s15", "s20"],
            ["s15"],
            "The section nearest to section a7302236 is owned by Invented Natural Gas Corp.",
            [],
        ),
        (
            ["s02", "l01"],
            ["s02"],
            "- Owner: Example Pipe Line Co., also the owner of Example trunk line",
            [],
        ),
        (["s02", "s07"], ["s02"], "- Diameter: 20 in, the same as section 9349612f", []),
        (
            ["s15", "s20"],
            ["s15", "s20"],
            "Section fcf4207a and section a7302236 are both owned by Invented Natural Gas Corp.",
            [],
        ),
        (
            ["s15", "s20"],
            ["s15", "s20"],
            "The owner of section fcf4207a and section a7302236 is Invented Natural Gas Corp.",
            [],
        ),
        (
            ["s15", "s20"],
            ["s15", "s20"],
            "The owner of section fcf4207a near section a7302236 is Invented Natural Gas Corp.",
            [],
        ),
        (
            ["s15", "s20"],
            ["s15", "s20"],
            "Section fcf4207a is first shown earlier than section a7302236. Its owner is Invented Natural Gas Corp.",
            [],
        ),
        (
            ["s02", "l01"],
            ["s02"],
            "Sampletown lateral is not part of Example trunk line. The owner is Example Pipe Line Co.",
            [],
        ),
        (
            ["s03", "s04", "s05", "s20"],
            ["s03"],
            "Sample Gas Co. is proposed as the owner of section 7228cfbd and was rejected for section fbfca50c.",
            [],
        ),
        (["s15", "s20"], [], "The owner of section fcf4207a is Invented Natural Gas Corp.", [NEAR]),
        (
            ["s15", "s20"],
            ["s20"],
            "Section fcf4207a is owned by Invented Natural Gas Corp.",
            [NEAR],
        ),
    ],
)
def test_a_value_is_cited_only_from_what_it_is_said_of(world, codes, attached, text, cited):
    said, _ = drawn(reading(world, *codes, attached=attached), text)
    sources = [said.refs[n].source for line in said.lines for p in line.pieces for n in p.sources]
    assert sources == cited
    assert plain(said) == text


def test_a_source_never_moves_past_a_value_it_does_not_back(world):
    said, _ = drawn(
        reading(world, "s02", "s15", "s20", attached=[]),
        "The diameter of Sampletown lateral is 20 in and one more owner is Invented Natural Gas Corp.",
    )
    assert f"*20 in*[{OWN}] and" in marked(said)


@pytest.mark.parametrize(
    ("codes", "text", "marks"),
    [
        (
            ["s02"],
            "It is owned by Example Pipe Line Co. and is shown on the 1932 map.",
            f"It is owned by *Example Pipe Line Co.*[{OWN}] and is shown on the 1932 map.",
        ),
        (
            ["s02"],
            "Example Pipe Line Co. owns it, and it is about 76 km long as drawn.",
            f"*Example Pipe Line Co.*[{OWN}] owns it, and it is about 76 km long as drawn.",
        ),
        (
            ["s07", "l01"],
            "Example Pipe Line Co. owns the pipeline and the diameter is 16 inches.",
            f"*Example Pipe Line Co.*[{PIPELINE}] owns the pipeline and the diameter is 16 inches.",
        ),
        (
            ["s02"],
            "- Owner: Example Pipe Line Co., March 1932, for this section and no other",
            f"- Owner: *Example Pipe Line Co.*, March 1932[{OWN}], for this section and no other",
        ),
    ],
)
def test_a_number_never_stands_after_something_else_that_is_said(world, codes, text, marks):
    said, _ = drawn(reading(world, *codes, attached=codes[:1]), text)
    assert marked(said) == marks


def test_the_owner_and_the_operator_are_told_apart(world):
    read = reading(world, "s05")
    another_claim(read, "operator", attribute_key="owner", value_text="Example Pipe Line Co.")
    said, _ = drawn(read, "The operator is unclear, and Example Pipe Line Co. is the owner.")
    assert "[Other Weekly, p. 9]" in marked(said)


def test_a_map_keeps_its_own_source_beside_a_value(world):
    said, _ = drawn(
        reading(world, "s02"), "- Owner: Example Pipe Line Co., first shown on the 1932 map"
    )
    assert marked(said) == (
        f"- Owner: *Example Pipe Line Co.*[{OWN}], first shown on the "
        f"*1932 map*[{MAP.format(1932)}]"
    )


def another_claim(read, attribute, **more):
    claim = next(c for c in read.claims.values() if c["attribute_key"] == attribute)
    citation = {**claim["citations"][0], "source_title": "Other Weekly", "locator": "p. 9"}
    copy = {**claim, "id": "another", "citations": [citation], **more}
    read.claims["another"] = copy
    return copy


def test_a_rejected_claim_backs_nothing_unless_it_is_said_rejected(world):
    read = reading(world, "s02")
    another_claim(read, "owner", status="rejected")
    said, _ = drawn(read, "Its owner is Example Pipe Line Co.")
    assert marked(said).endswith(f"*Example Pipe Line Co.*[{OWN}]")
    said, _ = drawn(read, "Example Pipe Line Co. was rejected as its owner.")
    assert marked(said).endswith("[Other Weekly, p. 9]")


@pytest.mark.parametrize(
    ("status", "text"),
    [
        (
            "candidate",
            "Its owner is Example Pipe Line Co., and nothing is proposed for its operator.",
        ),
        ("rejected", "Example Pipe Line Co. owns it, and an operator was rejected."),
    ],
)
def test_a_state_said_of_something_else_backs_nothing(world, status, text):
    read = reading(world, "s02")
    another_claim(read, "owner", status=status)
    assert "[" not in marked(drawn(read, text)[0])


@pytest.mark.parametrize(
    "text",
    [
        "- Owner and operator: Example Pipe Line Co.",
        "- Owner, operator: Example Pipe Line Co.",
        "It is owned and operated by Example Pipe Line Co.",
        "Yes, Example Pipe Line Co. owns and runs it.",
        "Example Pipe Line Co. is its owner and operator.",
    ],
)
def test_two_facts_said_at_once_need_a_source_each(world, text):
    read = reading(world, "s02")
    assert "[" not in marked(drawn(read, text)[0])
    another_claim(read, "owner", attribute_key="operator")
    assert f"[{OWN}][Other Weekly, p. 9]" in marked(drawn(read, text)[0])


def test_a_year_said_before_the_value_counts(world):
    read = reading(world, "s02")
    another_claim(read, "owner", valid_edtf="1938", start_earliest=None, start_latest=None)
    said, _ = drawn(read, "In 1938 its owner was Example Pipe Line Co.")
    assert marked(said).endswith("[Other Weekly, p. 9]")


def test_a_quotation_of_a_second_source_does_not_cite_the_first(world):
    read = reading(world, "s02")
    owner = next(c for c in read.claims.values() if c["attribute_key"] == "owner")
    second = {**owner["citations"][0], "source_title": "Other Weekly", "role": "confirms"}
    owner["citations"] = [
        *owner["citations"],
        {**second, "quote": "Another paper said this about the owner."},
    ]
    said, _ = drawn(read, 'A source says: "Another paper said this about the owner."')
    assert not any(piece.sources for line in said.lines for piece in line.pieces)


def test_words_that_cannot_be_cut_up_lose_no_answer(world, monkeypatch):
    read = reading(world, "s02")
    said, _ = drawn(read, "Both \u017fection fcf4207a is here.")
    assert plain(said) == "Both \u017fection fcf4207a is here."
    monkeypatch.setattr("src.answer.lines._numbers", lambda *_: 1 / 0)
    said, unclear = drawn(read, "Its diameter is 20 in.")
    assert said.lines == []
    assert unclear == 1


def test_where_it_is_not_clear_which_source_backs_a_value_there_is_no_number(world):
    said, unclear = drawn(
        reading(world, "s15", "s20", attached=[]), "An owner is Invented Natural Gas Corp."
    )
    assert marked(said) == "An owner is *Invented Natural Gas Corp.*"
    assert unclear == 1


def test_a_date_chooses_only_between_one_things_own_sources(world):
    read = reading(world, "s02")
    another_claim(read, "owner", valid_edtf="1938", start_earliest=None, start_latest=None)
    for text, cited in (
        ("Its owner is Example Pipe Line Co., 1938.", "[Other Weekly, p. 9]"),
        ("Its owner is Example Pipe Line Co., March 1932.", f"[{OWN}]"),
        ("Its owner is Example Pipe Line Co.", f"[{OWN}][Other Weekly, p. 9]"),
        ("Its owner is Example Pipe Line Co., 1950.", "1950."),
        ("Example Pipe Line Co. owned it in March 1932.", f"March 1932.[{OWN}]"),
        ("Yes, in 1938 it was owned by Example Pipe Line Co.", "[Other Weekly, p. 9]"),
        ("- Owner in 1938: Example Pipe Line Co.", "[Other Weekly, p. 9]"),
    ):
        assert marked(drawn(read, text)[0]).endswith(cited)


def test_values_that_disagree_each_have_their_source(world):
    said, _ = drawn(
        reading(world, "s05"),
        "The sources disagree: its operator is Example Pipe Line Co. or Sample Gas Co.",
    )
    assert marked(said) == (
        f"The sources disagree: its operator is *Example Pipe Line Co.*[{GAZETTE_32}, p. 44] or "
        f"*Sample Gas Co.*[{GAZETTE_38}, p. 120]"
    )


def test_a_proposed_value_is_marked_and_cited(world):
    said, _ = drawn(
        reading(world, "s03"), "Sample Gas Co. is proposed as its owner for 1938, not decided yet."
    )
    assert marked(said) == (
        "*Sample Gas Co.* is ~proposed~ as its owner for 1938, not decided yet."
        f"[{GAZETTE_38}, p. 112]"
    )


def test_a_name_that_only_names_a_thing_is_a_thing_and_cites_nothing(world):
    read = reading(world, "s07", "l01", attached=["s07"])
    said, _ = drawn(read, "Yes, it is part of Example trunk line.")
    assert marked(said) == "Yes, it is part of <Example trunk line>."
    said, _ = drawn(read, "- Name: Example trunk line")
    assert marked(said) == f"- Name: *Example trunk line*[{GAZETTE_32}, p. 40]"


def test_a_first_map_cites_that_map_and_only_the_map(world):
    said, _ = drawn(
        reading(world, "s02"),
        "It is first shown on the 1932 map, lies in Oklahoma and is about 76 km (47 miles) "
        "long as drawn.",
    )
    assert marked(said).startswith(f"It is first shown on the *1932 map*[{MAP.format(1932)}], lies")
    assert marked(said).endswith("long as drawn.")


def test_a_map_said_of_a_section_that_was_not_read_has_no_number(world):
    read = reading(world, "s02", "l01", attached=["s02"])
    said, _ = drawn(read, "Example trunk line is first shown on the 1932 map.")
    assert marked(said) == "<Example trunk line> is first shown on the *1932 map*."


def test_a_number_inside_a_longer_one_is_not_the_value(world):
    said, _ = drawn(reading(world, "s02"), "It is 120 in long and 20 inland.")
    assert marked(said) == "It is 120 in long and 20 inland."


def test_a_quotation_is_cited_and_not_marked(world):
    said, _ = drawn(
        reading(world, "s02"),
        'The page says: "The Example Pipe Line Co. has completed its line to Sampletown." '
        "No other source names it.",
    )
    assert marked(said) == (
        'The page says: "The Example Pipe Line Co. has completed its line to Sampletown."'
        f"[{GAZETTE_32}, p. 41] No other source names it."
    )


def test_a_value_entered_by_hand_has_no_number(world):
    read = reading(world, "s02")
    for claim in read.claims.values():
        for citation in claim["citations"]:
            citation["source_title"] = BY_HAND
    said, unclear = drawn(read, "- Owner: Example Pipe Line Co.")
    assert marked(said) == "- Owner: *Example Pipe Line Co.*"
    assert unclear == 0


def test_a_sentence_code_wrote_ends_with_what_it_rests_on(world):
    read = reading(world, "s02")
    owner = next(c for c in read.claims.values() if c["attribute_key"] == "owner")
    draft = {
        "kind": "fact",
        "text": "",
        "refs": [{"key": "c1", "type": "claim", "id": owner["id"]}],
    }
    answer = render(Draft.model_validate({"statements": [draft]}), read)
    add_lines(answer, read)
    (statement,) = answer.statements
    assert plain(statement) == statement.text
    assert [statement.refs[n].id for n in statement.lines[-1].pieces[-1].sources] == [owner["id"]]


def test_other_kinds_and_empty_lines_are_left_alone(world):
    read = reading(world, "s02")
    fixed = Answer(statements=[Statement(kind="refusal", text="No.")])
    assert add_lines(fixed, read) == 0
    assert fixed.statements[0].lines == []
    said, _ = drawn(read, "It is a section.\n\n- Diameter: 20 in")
    assert [line.item for line in said.lines] == [False, True]


def test_the_example_studio_reads_is_what_code_makes(world):
    said, _ = drawn(
        reading(world, "s02", "s05"),
        "- Same: no source names either\n"
        "- Different: owner, Example Pipe Line Co. for Sampletown lateral\n"
        "- Unknown: owner of section aa16d282",
    )
    answer = Answer(checked=True, statements=[said])
    path = ROOT / "contract/examples/answer-lines.json"
    assert json.loads(path.read_text()) == answer.model_dump(mode="json")
    assert all(isinstance(ref, Ref) for ref in said.refs)
