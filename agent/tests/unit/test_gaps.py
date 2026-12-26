"""What is not known yet (context.gap_facts), why an answer says what it says (the
why-lines), and a caution said once per answer (render.say_once)."""

import re

import pytest

from evals.world import FakeStore, load_world
from src.answer.render import (
    FIXED_LINES,
    SAID_ONCE,
    Read,
    Unfillable,
    dates_a_build,
    fixed_lines,
    render_statement,
    say_once,
)
from src.answer.schemas import Answer, DraftStatement, Statement
from src.worked_out import context


@pytest.fixture(scope="module")
def world():
    return load_world("small")


def gaps(world, code):
    feature = FakeStore(world).client().feature(world["codes"][code])
    counter = iter(range(1, 9))
    return {f.what: f for f in context.gap_facts(feature, [], lambda: f"W{next(counter)}")}


def test_when_it_was_built_is_not_known_and_the_first_map_is_no_build_date(world):
    built = gaps(world, "s01")["built"]
    assert built.text.startswith("No source gives a build date for section ")
    assert ". The 1932 map is the first to show it" in built.text
    assert "built" not in built.text  # the word a guard looks for in every answer
    assert built.text.endswith("a map year is not a build date.")
    assert len(built.rests_on) == 2  # the section, and the map claim the year comes from


def test_a_section_no_map_shows_says_only_that_it_is_not_known(world):
    built = gaps(world, "s12")["built"]
    assert built.text.startswith("No source gives a build date for") and "map" not in built.text


def test_what_is_missing_is_one_line_naming_each_fact(world):
    missing = gaps(world, "s01")["missing"]
    assert ": the name, the owner, the operator and the diameter." in missing.text
    assert missing.text.endswith("A build date is not known either.")


def test_a_fact_a_source_gives_is_not_listed_as_missing(world):
    missing = gaps(world, "s02")["missing"]
    assert "the owner" not in missing.text and "the diameter" not in missing.text
    assert "the name" in missing.text and "the operator" in missing.text


def test_a_proposal_waiting_is_said_beside_what_is_missing(world):
    missing = gaps(world, "s03")["missing"]
    assert "A value is proposed, and not decided yet, for the owner." in missing.text


def _known(feature, network, attributes):
    claim = next(c for c in feature["claims"] if c["status"] == "accepted")
    feature["network"] = network
    feature["claims"] = [
        *feature["claims"],
        *({**claim, "attribute_key": a, "value_text": "Known"} for a in attributes),
    ]
    return feature


def test_a_section_of_another_network_lacks_its_own_size(world):
    feature = FakeStore(world).client().feature(world["codes"]["s01"])
    feature["network"] = "electric"
    counter = iter(range(1, 9))
    missing = {f.what: f for f in context.gap_facts(feature, [], lambda: f"W{next(counter)}")}
    assert ": the name, the owner, the operator and the voltage." in missing["missing"].text


def test_a_section_with_every_fact_known_says_a_source_gives_each(world):
    feature = FakeStore(world).client().feature(world["codes"]["s02"])
    feature = _known(feature, "electric", ["name", "owner", "operator", "voltage"])
    counter = iter(range(1, 9))
    facts = {f.what: f for f in context.gap_facts(feature, [], lambda: f"W{next(counter)}")}
    assert "A source gives the name, owner, operator and voltage of " in facts["missing"].text


@pytest.mark.parametrize("topic", ["towns", "map_year", "touching", "drawn_length", "unknown"])
def test_a_why_question_gets_its_fixed_line_whatever_the_model_wrote(topic):
    draft = DraftStatement.model_validate(
        {"kind": "help", "topic": topic, "text": "Because I say so."}
    )
    assert render_statement(draft, Read()).text == FIXED_LINES[f"why_{topic}"]


def test_help_with_a_topic_that_is_not_its_own_is_blocked():
    # Stopped where the draft is read, or where it is rendered: never shown.
    draft = DraftStatement(kind="help", topic="network", text="Whatever the model wrote.")
    with pytest.raises(Unfillable):
        render_statement(draft, Read())


def test_no_why_line_names_the_system():
    for key, line in FIXED_LINES.items():
        if key.startswith("why_"):
            assert "store" not in line.lower() and "printing" not in line


def test_a_caution_is_kept_on_the_first_line_that_carries_it_only():
    caution = SAID_ONCE[0]
    answer = Answer(
        statements=[
            Statement(kind="worked_out", text=f"a is drawn touching b. {caution}"),
            Statement(kind="worked_out", text=f"c is drawn touching b. {caution}"),
            Statement(kind="worked_out", text="b is about 76 km long as drawn."),
        ]
    )
    texts = [s.text for s in say_once(answer).statements]
    assert texts == [
        f"a is drawn touching b. {caution}",
        "c is drawn touching b.",
        "b is about 76 km long as drawn.",
    ]


def test_a_caution_said_once_is_left_alone():
    answer = Answer(statements=[Statement(kind="worked_out", text=f"x. {SAID_ONCE[1]}")])
    assert say_once(answer).statements[0].text == f"x. {SAID_ONCE[1]}"


def test_every_help_topic_has_its_line_and_none_names_the_system():
    from src.answer.render import HELP_LINES

    for topic, key in HELP_LINES.items():
        draft = DraftStatement.model_validate(
            {"kind": "help", "topic": topic, "text": "Whatever the model wrote."}
        )
        line = render_statement(draft, Read()).text
        assert line == fixed_lines(None)[key]
        assert not re.search(r"\b(store|printing of store|candidate)\b", line.lower()), topic


def test_the_steps_use_studios_own_menu_words():
    assert "choose Make pipeline" in fixed_lines("gas")["help_make_pipeline"]
    assert (
        "choose Edit" in fixed_lines("gas")["help_edit"]
        and "Edit pipeline" in fixed_lines("gas")["help_edit"]
    )
    assert "Ask the Agent" in fixed_lines("gas")["help_ask"]


def test_the_steps_point_where_studio_shows_sources_and_a_pipelines_facts():
    # The sources pop-up opens from a fact in the right panel; a pipeline's own
    # facts are under its row in the list, not in the right panel.
    assert "click the fact in the right panel" in fixed_lines("gas")["help_sources"]
    assert "under its row in the list" in fixed_lines("gas")["help_pipeline_facts"]
    assert "owner" in fixed_lines("gas")["help_pipeline_facts"]


def _status(value, valid, *roles_kinds):
    return {
        "id": f"st-{value}",
        "attribute_key": "status",
        "status": "accepted",
        "value_text": value,
        "valid_edtf": valid,
        "citations": [{"role": role, "source_kind": kind} for role, kind in roles_kinds],
    }


@pytest.mark.parametrize(
    "claim, dates",
    [
        (_status("operational", "1940", ("states", "issue")), True),
        (_status("under_construction", "1939", ("states", "issue")), True),
        (_status("operational", "1931", ("map_shows", "map_sheet")), False),
        # A map and a text: Studio's list only knows of the map's date, so a map's.
        (_status("operational", "1931", ("map_shows", "map_sheet"), ("states", "issue")), False),
        (_status("decommissioned", "1960", ("states", "issue")), False),
        (_status("proposed", "1930", ("states", "issue")), False),
        (_status("operational", None, ("states", "issue")), False),
        (_status("operational", "1940"), False),
    ],
)
def test_a_build_date_is_read_only_where_studio_reads_one(claim, dates):
    assert dates_a_build(claim) is dates


def test_a_section_a_text_says_ran_from_a_year_has_a_build_date(world):
    feature = FakeStore(world).client().feature(world["codes"]["s01"])
    ran = _status("operational", "1940", ("states", "issue"))
    feature = {**feature, "claims": [*feature["claims"], ran]}
    counter = iter(range(1, 9))
    found = {f.what for f in context.gap_facts(feature, [], lambda: f"W{next(counter)}")}
    assert "built" not in found


def test_a_name_owner_or_operator_its_pipeline_has_is_not_missing(world):
    feature = FakeStore(world).client().feature(world["codes"]["s01"])
    line = {
        "claims": [
            {"attribute_key": "owner", "status": "accepted"},
            {"attribute_key": "operator", "status": "accepted"},
        ]
    }
    counter = iter(range(1, 9))
    facts = context.gap_facts(feature, [], lambda: f"W{next(counter)}", [line])
    missing = {f.what: f for f in facts}["missing"]
    assert "the owner" not in missing.text and "the operator" not in missing.text
    assert "the name" in missing.text
