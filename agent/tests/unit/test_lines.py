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


def test_a_bullet_is_about_the_thing_its_lead_line_names(world):
    said, _ = drawn(
        reading(world, "s15", "s20", attached=["s20"]),
        "The nearest is section fcf4207a. What is recorded:\n- Owner: Invented Natural Gas Corp.",
    )
    assert marked(said).endswith(f"*Invented Natural Gas Corp.*[{GAZETTE_32}, p. 52]")


def test_where_it_is_not_clear_which_source_backs_a_value_there_is_no_number(world):
    said, unclear = drawn(
        reading(world, "s15", "s20", attached=[]), "An owner is Invented Natural Gas Corp."
    )
    assert marked(said) == "An owner is *Invented Natural Gas Corp.*"
    assert unclear == 1


def test_a_date_settles_which_source_backs_a_value(world):
    said, unclear = drawn(
        reading(world, "s15", "s20", attached=[]), "An owner is Invented Natural Gas Corp., 1932."
    )
    assert marked(said).endswith(f"[{GAZETTE_32}, p. 52]")
    assert unclear == 0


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
