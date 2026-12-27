"""A change to the view asked for in words (view_flow.py): code reads the verb, the set
is the one find_sections found, and nothing in store changes. On the invented world."""

import pytest

from evals.world import FakeStore, load_world
from src.agent.graph import build_graph
from src.answer.schemas import Answer, Looking, MapView, Question, QuestionItem
from src.flows import view_flow
from src.flows.view_flow import Intent, read_intent
from tests.support import recording, scripted, studio_message


@pytest.fixture
def world():
    return load_world("small")


WORKED_OUT = {
    "statements": [
        {
            "kind": "worked_out",
            "text": "",
            "refs": [{"key": "w1", "type": "worked_out", "id": "W1"}],
        }
    ]
}


def ask(
    world,
    model,
    words,
    about=(),
    view=None,
    action=None,
    graph=None,
    config=None,
    id="q1",
    network="gas",
):
    store = FakeStore(world)
    graph = graph or build_graph(store=store.client(), model=model)
    question = {
        "words": words,
        "about": [{"kind": "section", "id": i} for i in about],
        "network": network,
    }
    if view is not None:
        question["view"] = view
    if action is not None:
        question["action"] = action
    out = graph.invoke({"messages": [studio_message(words, question, id=id)]}, config)
    return Answer.model_validate(out["answer"]), out, store


def in_oklahoma(world):
    from src.worked_out import network, states

    sections = network.sections_of(FakeStore(world).client().sections().rows)
    return [s.id for s in sections if "Oklahoma" in states.states_of(s.lines)]


# Reading the verb ------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("words", "kind"),
    [
        ("clear the filters", "clear"),
        ("could you remove all filters?", "clear"),
        ("reset my filters", "clear"),
        ("turn off all of the filters", "clear"),
        ("drop the filter", "clear"),
    ],
)
def test_clearing_the_filters_is_read_by_the_words_that_open_it(words, kind):
    assert read_intent(words) == Intent(kind)


@pytest.mark.parametrize(
    "words",
    [
        "Which sections are in New York?",
        "How many sections have no owner?",
        "show me the sections in New York",
        "How do I select several sections?",
        "what does highlight mean here",
        "Sections in Oklahoma",
        "I want to see what is selected",
        "Who owns this section?",
        # A change to the data is change_flow's, never the view's.
        "add these to the pipeline Example trunk line",
        "add it to that pipeline",
        "remove these from the pipeline",
        "take these out of their pipeline and add them to it",
        "set the owner to Example Co.",
        "filters: what do they do?",
        "How do I open a section?",
        "what is selected here",
        "why can't I see the owner of this?",
        "why can't I see sections in Ohio?",
        "why is this section unknown?",
        "clear the owner",
        # A pipeline by any name, a fact or a note: the data, never the selection.
        "add S-0142 and S-0143 to a new pipeline",
        "include S-0142 in Texas Eastern",
        "drop S-0142 from Texas Eastern",
        "add a note to S-0142",
        "remove the owner of S-0142",
        # One filter taken off is the Filters panel's, never the selection.
        "remove the filter on state",
        "drop the Ohio filter",
    ],
)
def test_a_question_and_a_change_to_the_data_are_never_a_command(words):
    assert read_intent(words) is None


@pytest.mark.parametrize(
    ("words", "place"),
    [
        ("zoom to New York", "New York"),
        ("Zoom in on Tulsa, Oklahoma.", "Tulsa, Oklahoma"),
        ("please go to the state of Kansas", "the state of Kansas"),
        ("fit the map to this", "this"),
        ("can you zoom to the selection?", "the selection?"),
        ("move the map to Moffat", "Moffat"),
    ],
)
def test_moving_the_map_is_read_with_its_place(words, place):
    assert read_intent(words) == Intent("zoom", place)


# Told to: the set is the change ----------------------------------------------------------


def test_told_to_select_the_found_set_is_the_whole_answer(world):
    model = scripted([("find_sections", {"then": "select", "state": "Oklahoma"})], WORKED_OUT)

    answer, out, _ = ask(world, model, "Select every section in Oklahoma")

    [statement] = answer.statements
    assert statement.kind == "view_change" and answer.checked
    view = statement.view
    assert (view.told, view.select, view.rule) == (True, "replace", "in Oklahoma")
    assert view.section_ids == in_oklahoma(world) and len(view.section_ids) == 6
    assert view.fit is None and view.parts == [] and not view.cut_short
    assert statement.text == "Found 6 sections in Oklahoma, for Studio to select."
    assert out["tools"] == ["find_sections"]


@pytest.mark.parametrize(
    ("words", "select", "said"),
    [
        ("also add the ones in Oklahoma", "add", "to add to the selection"),
        ("of these, only the ones in Oklahoma", "narrow", "to narrow the selection to"),
        ("drop the ones in Oklahoma", "drop", "to take out of the selection"),
    ],
)
def test_adding_narrowing_and_taking_away_carry_the_new_rule_alone(world, words, select, said):
    model = scripted([("find_sections", {"state": "Oklahoma", "then": select})], WORKED_OUT)

    answer, _, _ = ask(world, model, words, view={"selected": 9})

    [statement] = answer.statements
    assert statement.view.select == select and statement.view.told
    assert statement.view.section_ids == in_oklahoma(world)
    assert statement.text == f"Found 6 sections in Oklahoma, for Studio {said}."


def test_a_draft_that_fails_its_check_does_not_stop_a_selection_the_tool_found(world):
    wrong = {"statements": [{"kind": "answer", "text": "There are 999 of them.", "refs": []}]}
    model = scripted([("find_sections", {"then": "select", "in_line": False})], wrong)

    answer, _, _ = ask(world, model, "highlight the sections in no pipeline")

    assert [s.kind for s in answer.statements] == ["view_change"]
    assert answer.statements[0].view.rule == "in no pipeline"


def test_no_rule_given_selects_every_section_and_says_so(world):
    model = scripted([("find_sections", {"then": "select"})], WORKED_OUT)

    answer, _, _ = ask(world, model, "select every section")

    view = answer.statements[0].view
    assert len(view.section_ids) == 20 and view.rule == "in the network"


def test_nothing_found_by_two_rules_gives_each_rule_alone(world):
    model = scripted(
        [("find_sections", {"then": "select", "state": "Oklahoma", "first_shown": 1800})],
        WORKED_OUT,
    )

    answer, _, _ = ask(world, model, "select sections in Oklahoma first shown in 1800")

    view = answer.statements[0].view
    assert view.section_ids == [] and view.rule == "first shown on the 1800 map and in Oklahoma"
    assert [(p.words, len(p.section_ids)) for p in view.parts] == [
        ("first shown on the 1800 map", 0),
        ("in Oklahoma", 6),
    ]


# Asked: a button -------------------------------------------------------------------------


def test_a_question_keeps_its_answer_and_gains_the_set_as_a_button(world):
    model = scripted([("find_sections", {"state": "Oklahoma", "count_only": True})], WORKED_OUT)

    answer, _, _ = ask(world, model, "How many sections are in Oklahoma?")

    assert [s.kind for s in answer.statements] == ["worked_out", "view_change"]
    assert answer.statements[0].text.startswith("Sections in Oklahoma: 6 of the 20")
    view = answer.statements[1].view
    assert (view.told, view.select) == (False, "replace")
    assert view.section_ids == in_oklahoma(world)
    assert answer.statements[1].text == "Found 6 sections in Oklahoma, offered to select."


def test_a_question_that_finds_nothing_by_one_rule_offers_nothing(world):
    model = scripted([("find_sections", {"first_shown": 1800})], WORKED_OUT)

    answer, _, _ = ask(world, model, "Which sections first appear in 1800?")

    assert [s.kind for s in answer.statements] == ["worked_out"]


def test_a_question_that_finds_nothing_by_two_rules_offers_no_rule_alone(world):
    # Each rule alone is offered only when told to select (seen live: "which pipeline
    # might this belong to?" gained "In a pipeline: select 9").
    model = scripted([("find_sections", {"state": "Oklahoma", "first_shown": 1800})], WORKED_OUT)

    answer, _, _ = ask(world, model, "Which sections in Oklahoma first appear in 1800?")

    assert [s.kind for s in answer.statements] == ["worked_out"]


def test_a_set_asked_about_is_offered_only_when_it_holds_more_than_what_is_attached():
    found = {"ids": ["s-1"], "rule": "within 5 km of Alder as drawn", "parts": []}
    assert view_flow.offered_change(found, ["s-1"]) is None
    assert view_flow.offered_change({**found, "ids": []}, []) is None
    more = view_flow.offered_change({**found, "ids": ["s-1", "s-2"]}, ["s-1"])
    assert more is not None and more.view.section_ids == ["s-1", "s-2"]
    # Told to, it is made whatever it holds: Studio says when it is selected already.
    told = view_flow.told_change(found, Intent(kind="replace"))
    assert told.view.told


def test_the_whole_network_found_on_the_way_to_an_answer_is_not_offered():
    every = {"ids": ["s-1", "s-2"], "rule": "in the network", "parts": []}
    assert view_flow.offered_change(every, []) is None
    told = view_flow.told_change(every, Intent(kind="replace"))
    assert told.view.told and told.view.section_ids == ["s-1", "s-2"]


def test_a_question_that_reads_the_whole_network_offers_no_button(world):
    model = scripted([("find_sections", {})], WORKED_OUT)

    answer, _, _ = ask(world, model, "How many sections are there?")

    assert "view_change" not in [s.kind for s in answer.statements]


def test_a_question_about_what_is_attached_offers_nothing(world):
    s01 = world["codes"]["s01"]
    draft = {
        "statements": [
            {
                "kind": "unknown",
                "text": "",
                "refs": [{"key": "f1", "type": "feature", "id": s01}],
                "attribute": "owner",
            }
        ]
    }

    answer, _, _ = ask(world, scripted(draft), "Who owns this section?", [s01])

    assert [s.kind for s in answer.statements] == ["unknown"]


# What the model is told ------------------------------------------------------------------


def test_the_model_is_told_the_selection_in_counts(world):
    model = recording([("find_sections", {"lacking": "owner"})], WORKED_OUT)
    view = {"selected": 143, "selected_by": "in New York and in no pipeline"}

    ask(world, model, "of these, only the ones with no owner", view=view)

    first = model.sent[0]
    assert (
        "143 sections are selected, selected by the rule: in New York and in no pipeline" in first
    )


def test_a_plain_question_says_nothing_about_selecting(world):
    model = recording([("find_sections", {"lacking": "owner"})], WORKED_OUT)

    ask(world, model, "How many sections have no owner?")

    assert "telling you to change which sections" not in model.sent[0]
    assert "are selected" not in model.sent[0]


# Moving the map: no model ----------------------------------------------------------------


def test_zoom_to_a_state_gives_its_bounds_and_needs_no_model(world):
    answer, out, store = ask(world, scripted(), "zoom to the state of Oklahoma")

    [statement] = answer.statements
    fit = statement.view.fit
    assert statement.kind == "view_change" and statement.view.told
    assert statement.view.select is None and statement.view.section_ids == []
    assert fit.place == "Oklahoma" and statement.text == "Moved the map to Oklahoma."
    assert fit.bounds is not None
    west, south, east, north = fit.bounds
    assert -104 < west < east < -94 and 33 < south < north < 38
    assert out["tools"] == [] and store.requests == []


def test_zoom_to_a_town_gives_a_box_around_it(world):
    answer, _, _ = ask(world, scripted(), "zoom to Moffat, Colorado")

    fit = answer.statements[0].view.fit
    assert fit.place == "Moffat, Colorado"
    assert fit.bounds is not None
    west, south, east, north = fit.bounds
    assert east - west == pytest.approx(0.5) and north - south == pytest.approx(0.5)


def test_a_town_in_several_states_is_the_one_near_the_network_or_is_asked(world):
    answer, _, _ = ask(world, scripted(), "go to Temple")

    [statement] = answer.statements
    assert statement.kind == "clarify" and statement.view is None
    assert statement.text.startswith("There are towns called Temple in ")
    assert statement.text.endswith("Which one?")


def test_zoom_to_what_is_attached_or_to_the_selection(world):
    s01, s02 = world["codes"]["s01"], world["codes"]["s02"]

    attached, _, _ = ask(world, scripted(), "zoom to these", [s01, s02])
    selection, _, _ = ask(world, scripted(), "zoom to the selection")
    nothing_attached, _, _ = ask(world, scripted(), "fit the map to this")

    assert attached.statements[0].view.fit.section_ids == [s01, s02]
    assert selection.statements[0].view.fit.selection
    assert nothing_attached.statements[0].view.fit.selection


def test_a_place_that_is_none_gets_the_fixed_line(world):
    answer, _, _ = ask(world, scripted(), "zoom to Exampleton")

    [statement] = answer.statements
    assert (statement.kind, statement.text) == ("refusal", view_flow.LINES["no_place"])


# What came of it -------------------------------------------------------------------------


def test_what_came_of_a_view_change_is_recorded_and_can_be_undone(world):
    from langgraph.checkpoint.memory import InMemorySaver

    store = FakeStore(world)
    model = scripted([("find_sections", {"then": "select", "state": "Oklahoma"})], WORKED_OUT)
    graph = build_graph(store=store.client(), model=model)
    graph.checkpointer = InMemorySaver()
    config = {"configurable": {"thread_id": "t1"}}
    answer, _, _ = ask(world, model, "select the sections in Oklahoma", graph=graph, config=config)
    offer = answer.statements[0].view.id

    for n, (state, line) in enumerate(
        [("done", "Done."), ("undone", "Undone. The view is as it was.")]
    ):
        said, _, _ = ask(
            world,
            model,
            "",
            action={"kind": "outcome", "offer": offer, "state": state, "detail": "Selected 6"},
            graph=graph,
            config=config,
            id=f"o{n}",
        )
        assert [(s.kind, s.text) for s in said.statements] == [("changed", line)]


def test_nothing_is_ever_written_for_a_view_change(world):
    model = scripted([("find_sections", {"state": "Oklahoma"})], WORKED_OUT)

    _, _, store = ask(world, model, "select the sections in Oklahoma")

    assert all(r.startswith("/") for r in store.requests)
    assert not [r for r in store.requests if "POST" in r or "bundles" in r]


def test_store_failing_while_a_town_is_placed_is_said_as_that(world):
    from src.answer.render import FIXED_LINES

    store = FakeStore(world, fail="unreachable")
    graph = build_graph(store=store.client(), model=scripted())
    words = "zoom to Temple"
    out = graph.invoke({"messages": [studio_message(words, {"words": words}, id="q1")]})

    assert out["answer"]["statements"][0]["text"] == FIXED_LINES["store_unreachable"]


@pytest.mark.parametrize(
    "words",
    [
        "set the line to something else",
        "add S-0142 and S-0143 to a new pipeline",
        "include S-0142 in Texas Eastern",
        "add a note to S-0142",
        "remove the owner of S-0142",
    ],
)
def test_a_change_to_the_data_code_cannot_read_is_still_refused(world, words):
    from src.flows import change_flow

    answer, _, _ = ask(world, scripted(), words)

    assert [(s.kind, s.text) for s in answer.statements] == [
        ("refusal", change_flow.cannot_read("gas"))
    ]


# Filtering: the Filters panel and the switch, never the selection (R46 to R50) -----------


def settings_of(view):
    return [(s.words, s.filter, s.value, s.low, s.high) for s in view.settings]


def test_told_to_filter_sends_each_rule_as_its_filter_and_selects_nothing(world):
    model = scripted(
        [("find_sections", {"then": "filter", "state": "Oklahoma", "in_line": False})],
        WORKED_OUT,
    )

    answer, out, _ = ask(world, model, "Filter to sections in Oklahoma in no pipeline")

    [statement] = answer.statements
    view = statement.view
    assert (view.told, view.filter, view.select) == (True, "set", None)
    assert settings_of(view) == [
        ("in Oklahoma", "state", "Oklahoma", None, None),
        ("in no pipeline", "pipeline", "none", None, None),
    ]
    # The found set rides along: Studio sets a filter only where its count agrees.
    assert set(view.section_ids) <= set(in_oklahoma(world)) and view.section_ids
    n = len(view.section_ids)
    assert statement.text == (
        f"Found {n} section{'' if n == 1 else 's'} in Oklahoma and in no pipeline, "
        "for Studio to set its filters to."
    )
    assert out["tools"] == ["find_sections"]


@pytest.mark.parametrize(
    ("rules", "expected"),
    [
        ({"lacking": "owner"}, [("with no known owner", "lacking", "owner", None, None)]),
        ({"first_shown": 1932}, [("first shown on the 1932 map", "first_shown", None, 1932, 1932)]),
        (
            {"first_shown_from": 1930, "first_shown_to": 1940},
            [("first shown on a map of 1930 to 1940", "first_shown", None, 1930, 1940)],
        ),
        (
            {"first_shown_to": 1940},
            [("first shown on a map of 1940 or earlier", "first_shown", None, None, 1940)],
        ),
        (
            {"proposal_waiting": True},
            [("with a claim waiting for review", "proposal_waiting", None, None, None)],
        ),
        (
            {"end": "proposed"},
            [("with an end proposed, not decided yet", "proposed_end", None, None, None)],
        ),
        (
            {"longer_than_km": 10, "shorter_than_km": 50},
            [
                ("longer than 10 km as drawn", "length", None, 10, None),
                ("shorter than 50 km as drawn", "length", None, None, 50),
            ],
        ),
        # No filter says these: sent as words only, for Studio to say so (R47).
        ({"in_line": True}, [("in a pipeline", None, None, None, None)]),
        ({"end": "no_longer_shown"}, [("no longer shown on a later map", None, None, None, None)]),
    ],
)
def test_each_rule_goes_as_its_filter_or_as_none(world, rules, expected):
    model = scripted([("find_sections", {**rules, "then": "filter"})], WORKED_OUT)

    answer, _, _ = ask(world, model, "show only those")

    assert settings_of(answer.statements[0].view) == expected


def test_a_rule_near_a_town_has_no_filter(world):
    model = scripted([("find_sections", {"then": "filter", "near": "Tulsa, Oklahoma"})], WORKED_OUT)

    answer, _, _ = ask(world, model, "filter to sections near Tulsa, Oklahoma")

    [setting] = answer.statements[0].view.settings
    assert setting.filter is None and setting.words.startswith("within 5 km of Tulsa")


def test_a_select_answer_carries_the_settings_for_filter_to_these(world):
    model = scripted([("find_sections", {"then": "select", "state": "Oklahoma"})], WORKED_OUT)

    answer, _, _ = ask(world, model, "Select every section in Oklahoma")

    view = answer.statements[0].view
    assert (view.select, view.filter) == ("replace", None)
    assert settings_of(view) == [("in Oklahoma", "state", "Oklahoma", None, None)]


def test_clearing_the_filters_needs_no_model_and_no_store(world):
    answer, out, _ = ask(world, scripted(), "clear the filters")

    [statement] = answer.statements
    view = statement.view
    assert (view.told, view.filter, view.select, view.settings) == (True, "clear", None, [])
    assert statement.text == "Told Studio to clear the filters."
    assert out["tools"] == []


# Looking: the view said back, why a section is hidden, a thing opened (R54, R55) ---------


@pytest.mark.parametrize(
    ("words", "intent"),
    [
        ("what am I looking at?", Intent("look", what="view")),
        ("Which filters are on?", Intent("look", what="view")),
        ("how many sections are selected", Intent("look", what="view")),
        ("why can't I see S-0142?", Intent("look", "S-0142", "why_hidden")),
        ("why is the section S-0142 not on the map?", Intent("look", "S-0142", "why_hidden")),
        ("Why is this hidden?", Intent("look", "", "why_hidden")),
        ("open the filters", Intent("look", what="filters")),
        ("open S-0142", Intent("look", "S-0142", "section")),
        ("please open this section", Intent("look", "", "section")),
        ("open the pipeline", Intent("look", "", "pipeline")),
        ("open pipeline P-001", Intent("look", "P-001", "pipeline")),
        ("open the North line", Intent("look", "the North line", "section")),
        ("show the sources for its owner", Intent("look", "", "sources", "owner")),
        (
            "open the sources for the owner of S-0142",
            Intent("look", "S-0142", "sources", "owner"),
        ),
        (
            "show me the sources for S-0142's diameter",
            Intent("look", "S-0142", "sources", "diameter"),
        ),
        ("open sources for first seen", Intent("look", "", "sources", "first seen")),
    ],
)
def test_looking_is_read_with_its_thing(words, intent):
    assert read_intent(words) == intent


def look_of(answer):
    [statement] = answer.statements
    assert statement.kind == "view_change" and statement.view.told
    assert statement.view.select is None and statement.view.section_ids == []
    return statement.view.look, statement.text


def test_the_view_is_said_back_as_studio_told_it_with_no_model(world):
    view = {
        "selected": 12,
        "selected_by": "in Oklahoma",
        "scope": "unplaced",
        "filters": ["Oklahoma", "10 km or longer"],
        "query": "alder",
    }

    answer, out, _ = ask(world, scripted(), "what am I looking at?", view=view)

    look, text = look_of(answer)
    assert look.what == "view" and look.said == text
    assert text == (
        "The switch is on Unplaced. Filters on: Oklahoma; 10 km or longer. "
        'The search box holds "alder". 12 sections are selected, by the rule: in Oklahoma.'
    )
    assert out["tools"] == []


def test_a_bare_view_and_a_question_with_none(world):
    answer, _, _ = ask(world, scripted(), "which filters are on?", view={"scope": "all"})
    assert look_of(answer)[1] == "The switch is on All. No filters are on. Nothing is selected."

    answer, _, _ = ask(world, scripted(), "which filters are on?", view={"selected": 1})
    assert look_of(answer)[1] == "No filters are on. 1 section is selected."

    answer, _, _ = ask(world, scripted(), "which filters are on?")
    assert look_of(answer)[1] == view_flow.LINES["no_view"]


def test_the_map_view_sent_with_a_question_is_said_back(world):
    view = {
        "selected": 0,
        "map_view": {"place": "Sampleton", "across_km": 80, "bounds": [-97, 35, -96, 36]},
    }
    answer, _, _ = ask(world, scripted(), "what am I looking at?", view=view)
    assert look_of(answer)[1] == (
        "No filters are on. The map shows around Sampleton, about 80 km across. "
        "Nothing is selected."
    )


def test_the_model_is_told_what_here_means_and_that_it_cannot_read_by_place():
    question = Question(
        words="which of these here have no owner?",
        view=Looking(
            selected=3,
            map_view=MapView(place=None, across_km=12, bounds=[-97, 35, -96.9, 35.1]),
        ),
    )
    note = view_flow.note_for(question)
    assert '3 sections are selected. "These"' in note
    assert "The map shows a part of the network, about 12 km across." in note
    assert "you cannot read sections by where the map is" in note
    assert view_flow.note_for(Question(words="hi")) == ""


def test_a_wide_map_is_said_by_its_state():
    wide = MapView(place="Oklahoma", across_km=486, bounds=[-100, 34, -95, 37])
    note = view_flow.note_for(Question(words="what is here?", view=Looking(map_view=wide)))
    assert "The map shows the state of Oklahoma, about 486 km across." in note


def test_here_is_where_the_attached_things_are_when_no_map_view_is_sent():
    question = Question(
        words="what is near here?",
        about=[QuestionItem(kind="section", id="s-1")],
        view=Looking(selected=1),
    )
    assert '"near here" mean where the attached things are' in view_flow.note_for(question)


def test_a_thing_named_goes_to_studio_in_the_persons_words(world):
    answer, out, _ = ask(world, scripted(), "why can't I see S-0142?", [world["codes"]["s01"]])

    look, text = look_of(answer)
    assert (look.what, look.named, look.section_id) == ("why_hidden", "S-0142", None)
    assert text == 'Asked Studio why "S-0142" is not on the screen.'
    assert out["tools"] == []


def test_this_is_what_is_attached(world):
    s01 = world["codes"]["s01"]

    answer, _, _ = ask(world, scripted(), "open this", [s01])
    look, text = look_of(answer)
    assert (look.what, look.section_id, look.named) == ("section", s01, None)
    assert text == "Told Studio to open what is attached."

    answer, _, _ = ask(world, scripted(), "show the sources for its owner", [s01])
    look, text = look_of(answer)
    assert (look.what, look.section_id, look.attribute) == ("sources", s01, "owner")
    assert text == "Told Studio to open the sources for the owner of what is attached."

    # The pipeline of the attached section: Studio knows which it is in.
    answer, _, _ = ask(world, scripted(), "open the pipeline", [s01])
    look, _ = look_of(answer)
    assert (look.what, look.section_id, look.pipeline_id) == ("pipeline", s01, None)


def test_an_attached_pipeline_is_opened_by_its_id(world):
    store = FakeStore(world)
    graph = build_graph(store=store.client(), model=scripted())
    words = "open this pipeline"
    question = {"words": words, "about": [{"kind": "pipeline", "id": "p-attached"}]}

    out = graph.invoke({"messages": [studio_message(words, question, id="q1")]})

    look, _ = look_of(Answer.model_validate(out["answer"]))
    assert (look.what, look.pipeline_id, look.section_id) == ("pipeline", "p-attached", None)


def test_this_with_nothing_attached_gets_the_fixed_line(world):
    answer, _, _ = ask(world, scripted(), "open this")

    assert [(s.kind, s.text) for s in answer.statements] == [
        ("refusal", view_flow.LINES["no_thing"])
    ]


def test_the_filters_panel_is_opened_with_no_model(world):
    answer, _, _ = ask(world, scripted(), "open the filters")

    look, text = look_of(answer)
    assert look.what == "filters" and text == "Opened the Filters panel."


# Choosing, grouping and styling (the redesign, contract version 4) ----------------------


@pytest.mark.parametrize(
    ("words", "group"),
    [
        ("Group by state", "state"),
        ("please group the table by first seen", "first_seen"),
        ("Group by who traced them", "traced_by"),
        ("Ungroup", "none"),
        ("Stop grouping", "none"),
    ],
)
def test_grouping_is_read_by_code_with_no_model_call(world, words, group):
    answer, _, _ = ask(world, scripted(), words)

    [statement] = answer.statements
    assert statement.kind == "view_change"
    assert (statement.view.told, statement.view.group) == (True, group)
    assert statement.view.section_ids == []


def test_a_fact_the_table_cannot_group_by_gets_the_fixed_line(world):
    answer, _, _ = ask(world, scripted(), "Group by colour of the pipe")

    assert [(s.kind, s.text) for s in answer.statements] == [
        ("refusal", view_flow.LINES["no_group"])
    ]


@pytest.mark.parametrize(
    ("words", "kind", "named"),
    [
        ("Show unplaced", "unplaced", None),
        ("Choose all sections", "all", None),
        ("Choose the pipeline Sample trunk", "pipeline", "Sample trunk"),
    ],
)
def test_choosing_in_the_left_list_is_read_by_code(world, words, kind, named):
    answer, _, _ = ask(world, scripted(), words)

    [statement] = answer.statements
    assert statement.view.choose is not None
    assert (statement.view.choose.kind, statement.view.choose.named) == (kind, named)
    # A choice never touches the selection.
    assert statement.view.select is None


@pytest.mark.parametrize(
    ("words", "colour", "hidden", "label"),
    [
        ("hide the pipeline Sample trunk on the map", None, True, None),
        ("Show Sample trunk on the map again", None, False, None),
        ("Label Sample trunk on the map", None, None, True),
        ("Remove the label of Sample trunk", None, None, False),
    ],
)
def test_styling_a_pipeline_is_read_by_code(world, words, colour, hidden, label):
    answer, _, _ = ask(world, scripted(), words)

    [statement] = answer.statements
    style = statement.view.style
    assert style is not None and style.named == "Sample trunk"
    assert (style.colour, style.hidden, style.label) == (colour, hidden, label)


@pytest.mark.parametrize(
    ("words", "named", "colour", "asked", "fade"),
    [
        # The request that got "I cannot explain Studio" before C11; the owner,
        # 2026-12-14: red is drawn red.
        ("can we color the pipeline gas company to red", "gas company", "red", None, False),
        ("Colour the Gas Company pipeline red", "the Gas Company", "red", None, False),
        ("Colour Sample trunk green", "Sample trunk", "green", None, False),
        ("Colour Sample trunk orange", "Sample trunk", "orange", None, False),
        ("Colour Sample trunk violet", "Sample trunk", "purple", None, False),
        ("Colour Sample trunk yellow", "Sample trunk", "yellow", None, False),
        ("Colour Sample trunk light blue", "Sample trunk", "chart-4", None, False),
        ("make Sample trunk navy please", "Sample trunk", "chart-2", None, False),
        # No colour on the map for it: the default, and Studio says so.
        ("Colour Sample trunk teal", "Sample trunk", "purple", "teal", False),
        ("Paint Sample trunk slate, and fade the rest", "Sample trunk", "chart-3", None, True),
        # Blue is the deep blue, never the selection's.
        (
            "let's colour Sample trunk blue and fade every other line",
            "Sample trunk",
            "chart-2",
            None,
            True,
        ),
        # No colour named: the default, with nothing to say about it.
        ("Colour the Sample trunk pipeline", "the Sample trunk", "purple", None, False),
        ("colour in Sample trunk and fade the rest", "Sample trunk", "purple", None, True),
    ],
)
def test_colouring_a_named_set_is_read_by_code_in_the_colour_asked_for(
    world, words, named, colour, asked, fade
):
    answer, _, store = ask(world, scripted(), words)

    [statement] = answer.statements
    drawn = statement.view.colour_set
    assert statement.kind == "view_change" and statement.view.told
    assert drawn is not None and drawn.named == named
    assert (drawn.colour, drawn.asked, drawn.fade_others) == (colour, asked, fade)
    # Only the view: no style, no selection, nothing read from store.
    assert statement.view.style is None and statement.view.select is None
    assert store.requests == []


def test_colouring_what_is_attached_or_selected_names_it_by_id_or_as_the_selection(world):
    section = world["codes"]["s02"]
    answer, _, _ = ask(world, scripted(), "Colour it blue", about=[section])
    assert answer.statements[0].view.colour_set.section_ids == [section]

    answer, _, _ = ask(world, scripted(), "Colour these dark slate")
    drawn = answer.statements[0].view.colour_set
    assert drawn.selection and drawn.colour == "chart-5" and drawn.section_ids == []

    answer, _, _ = ask(world, scripted(), "Paint the selection grey")
    assert answer.statements[0].view.colour_set.selection


def test_colouring_an_attached_pipeline_names_it_by_id(world):
    store = FakeStore(world)
    graph = build_graph(store=store.client(), model=scripted())
    words = "Colour it light blue"
    question = {"words": words, "about": [{"kind": "pipeline", "id": "p-attached"}]}

    out = graph.invoke({"messages": [studio_message(words, question, id="q1")]})

    [statement] = Answer.model_validate(out["answer"]).statements
    drawn = statement.view.colour_set
    assert (drawn.pipeline_id, drawn.named, drawn.colour) == ("p-attached", None, "chart-4")
    assert statement.text == "Told Studio to colour the attached pipeline light blue on the map."
    assert store.requests == []


@pytest.mark.parametrize(
    ("words", "fact"),
    [
        ("Colour the map by owner", "owner"),
        ("color by diameter", "diameter"),
        ("colour the map by pipe size", "diameter"),
        ("Colour the lines by their first shown", "first_seen"),
        ("can we colour the sections by state", "state"),
        ("Colour by who traced them", "traced_by"),
    ],
)
def test_colouring_by_a_fact_is_read_by_code(world, words, fact):
    answer, _, store = ask(world, scripted(), words)

    [statement] = answer.statements
    assert statement.view.colour_by is not None and statement.view.colour_by.fact == fact
    assert statement.view.colour_set is None and store.requests == []


def test_a_fact_the_map_cannot_colour_by_gets_the_fixed_line(world):
    answer, _, _ = ask(world, scripted(), "Colour the map by mood")

    assert [(s.kind, s.text) for s in answer.statements] == [
        ("refusal", view_flow.no_colour_by("gas"))
    ]
    assert view_flow.no_colour_by("gas") == (
        "I can colour the map by Owner, Operator, Diameter, First seen, Last seen, State, "
        "Length, Pipeline or Traced by."
    )


@pytest.mark.parametrize(
    ("network", "words", "fact"),
    [
        ("electric", "colour by voltage", "voltage"),
        ("electric", "colour the map by size", "voltage"),
        ("road", "colour by lanes", "lanes"),
        ("road", "colour by gauge", "gauge"),
    ],
)
def test_colouring_by_a_fact_is_the_networks_own(world, network, words, fact):
    answer, _, _ = ask(world, scripted(), words, network=network)

    [statement] = answer.statements
    assert statement.view.colour_by is not None and statement.view.colour_by.fact == fact


def test_another_networks_fact_is_not_one_to_colour_by(world):
    answer, _, _ = ask(world, scripted(), "colour by diameter", network="electric")

    [statement] = answer.statements
    assert statement.kind == "refusal" and "Voltage" in statement.text
    assert "Diameter" not in statement.text


def test_a_question_about_colours_stays_a_question():
    assert read_intent("How do I colour a pipeline red?") is None
    assert read_intent("why is Sample trunk blue?") is None


@pytest.mark.parametrize("words", ["Colour the map", "colour every line", "Paint everything"])
def test_colouring_the_whole_map_with_no_fact_is_not_a_set(words):
    intent = read_intent(words)
    assert intent is None or intent.kind != "colour"


def test_styling_with_nothing_attached_or_named_asks_which(world):
    answer, _, _ = ask(world, scripted(), "Hide this")

    assert [(s.kind, s.text) for s in answer.statements] == [
        ("refusal", view_flow.LINES["no_pipeline"])
    ]


def test_a_rule_on_an_attribute_comes_as_its_filter_row(world):
    model = scripted(
        [
            (
                "find_sections",
                {
                    "then": "filter",
                    "where": [{"attribute": "owner", "comparison": "contains", "value": "Gas"}],
                },
            )
        ],
        WORKED_OUT,
    )

    answer, _, _ = ask(world, model, "Filter to sections whose owner contains Gas")

    [setting] = answer.statements[0].view.settings
    assert (setting.fact, setting.comparison, setting.values) == ("owner", "contains", ["Gas"])


def test_a_filter_of_the_panel_comes_with_its_row_too(world):
    model = scripted(
        [("find_sections", {"then": "filter", "state": "Oklahoma", "in_line": False})],
        WORKED_OUT,
    )

    answer, _, _ = ask(world, model, "Filter to sections in Oklahoma in no pipeline")

    state, unplaced = answer.statements[0].view.settings
    assert (state.fact, state.comparison, state.values) == ("state", "is", ["Oklahoma"])
    assert unplaced.fact is None and unplaced.kept


def test_a_kept_version_3_answer_with_a_company_filter_still_reads():
    old = {
        "version": 3,
        "checked": True,
        "statements": [
            {
                "kind": "view_change",
                "text": "Found 1 section whose owner is Sample Gas, for Studio to set its filters to.",
                "view": {
                    "id": "v1",
                    "told": True,
                    "section_ids": ["s1"],
                    "filter": "set",
                    "settings": [
                        {
                            "words": "whose owner is Sample Gas",
                            "filter": "company",
                            "value": "Sample Gas",
                        }
                    ],
                },
            }
        ],
    }
    answer = Answer.model_validate(old)
    assert answer.statements[0].view.settings[0].filter == "company"


@pytest.mark.parametrize(
    "view",
    [
        {"selected": 0, "chosen": "Unplaced", "grouped_by": "State", "hidden": ["Sample trunk"]},
        {"selected": 0, "scope": "pipelines", "filters": ["State: Ohio"]},
    ],
)
def test_the_view_is_read_with_chosen_and_with_the_old_scope(view):
    from src.answer.schemas import Question

    question = Question.model_validate({"words": "what am I looking at", "view": view})
    intent = read_intent("what am I looking at")
    assert intent is not None
    said = view_flow.look(question, intent)

    assert said.view.look.said
    if "chosen" in view:
        assert "The list shows Unplaced." in said.text
        assert "grouped by State" in said.text


# A greeting before a command ------------------------------------------------------------


def test_a_greeting_before_colouring_needs_no_model(world):
    answer, _, store = ask(world, scripted(), "Hello! Colour the map by owner")

    [statement] = answer.statements
    assert statement.view.colour_by is not None and statement.view.colour_by.fact == "owner"
    assert store.requests == []


@pytest.mark.parametrize(
    ("words", "kind"),
    [
        ("Good morning, clear the filters", "clear"),
    ],
)
def test_a_greeting_opens_no_command_and_hides_none(words, kind):
    assert read_intent(words) == Intent(kind)


def test_a_question_after_a_greeting_still_goes_to_the_model(world):
    model = recording([("find_sections", {"lacking": "owner"})], WORKED_OUT)

    answer, _, _ = ask(world, model, "hi, how many sections have no owner?")

    assert model.sent, "the model answered it"
    assert "telling you to" not in model.sent[0]
    assert not any(s.view is not None and s.view.told for s in answer.statements)


# What Studio is sent for each rule (frozen in plan 2026-12-14-002, U0; kept as the
# specification): the catalogue's filter, and the row that says it, or why there is none.


def setting_rows(view):
    return [
        (s.filter, s.value, s.low, s.high, s.fact, s.comparison, s.values, s.kept)
        for s in view.settings
    ]


def where(attribute, comparison, value=None, value_to=None):
    rule = {"attribute": attribute, "comparison": comparison}
    if value is not None:
        rule["value"] = value
    if value_to is not None:
        rule["value_to"] = value_to
    return {"where": [rule]}


@pytest.mark.parametrize(
    ("rules", "expected"),
    [
        (
            {"state": "Oklahoma"},
            [("state", "Oklahoma", None, None, "state", "is", ["Oklahoma"], None)],
        ),
        (
            {"in_line": False},
            [
                (
                    "pipeline",
                    "none",
                    None,
                    None,
                    None,
                    None,
                    [],
                    "Unplaced is chosen in the left list.",
                )
            ],
        ),
        (
            {"lacking": "owner"},
            [("lacking", "owner", None, None, "owner", "unknown", [], None)],
        ),
        (
            {"proposal_waiting": True},
            [("proposal_waiting", None, None, None, "*", "proposal-waiting", [], None)],
        ),
        (
            {"end": "proposed"},
            [("proposed_end", None, None, None, "proposed_end", "any-of", ["end", "cut"], None)],
        ),
        (
            {"longer_than_km": 10},
            [("length", None, 10, None, "length", "at-least", [], None)],
        ),
        (
            {"first_shown_from": 1930, "first_shown_to": 1940},
            [("first_shown", None, 1930, 1940, "first_seen", "between", [], None)],
        ),
        (
            where("owner", "is", "Example Pipe Line Co."),
            [
                (
                    "company",
                    "Example Pipe Line Co.",
                    None,
                    None,
                    "owner",
                    "is",
                    ["Example Pipe Line Co."],
                    None,
                )
            ],
        ),
        (
            where("owner", "contains", "Pipe"),
            [(None, None, None, None, "owner", "contains", ["Pipe"], None)],
        ),
        (
            where("owner", "is_not", "Example Pipe Line Co."),
            [(None, None, None, None, "owner", "is-not", ["Example Pipe Line Co."], None)],
        ),
        (
            where("diameter", "is", "20 in"),
            [(None, None, None, None, "diameter", "is", ["20 in"], None)],
        ),
        (
            where("diameter", "at_least", "13 in"),
            [(None, None, 13, None, "diameter", "at-least", [], None)],
        ),
        (
            where("diameter", "at_most", "16 in"),
            [(None, None, None, 16, "diameter", "at-most", [], None)],
        ),
        (
            where("diameter", "between", "10 in", "20 in"),
            [(None, None, 10, 20, "diameter", "between", [], None)],
        ),
        (
            where("operator", "unknown"),
            [("lacking", "operator", None, None, "operator", "unknown", [], None)],
        ),
        (
            where("owner", "proposal_waiting"),
            [(None, None, None, None, "owner", "proposal-waiting", [], None)],
        ),
        (
            where("owner", "known"),
            [
                (
                    None,
                    None,
                    None,
                    None,
                    None,
                    None,
                    [],
                    "Studio has no filter for a value that is known.",
                )
            ],
        ),
        (
            where("diameter", "disagree"),
            [
                (
                    None,
                    None,
                    None,
                    None,
                    None,
                    None,
                    [],
                    "Studio has no filter for sources that disagree.",
                )
            ],
        ),
        (
            {"in_line": True},
            [(None, None, None, None, None, None, [], "Studio has no filter that says this.")],
        ),
    ],
)
def test_each_rule_goes_to_studio_as_its_filter_and_its_row(world, rules, expected):
    model = scripted([("find_sections", {**rules, "then": "filter"})], WORKED_OUT)

    answer, _, _ = ask(world, model, "show only those")

    [statement] = answer.statements
    assert (statement.view.told, statement.view.filter) == (True, "set")
    assert setting_rows(statement.view) == expected


SEL = {"selected": 4}


def test_a_question_by_owner_gets_its_table_and_no_button(world):
    model = scripted([("find_sections", where("owner", "is", "Example Pipe Line Co."))], WORKED_OUT)

    answer, _, _ = ask(world, model, "Which sections does Example Pipe Line Co. own?")

    assert [s.kind for s in answer.statements] == ["worked_out", "widget"]
    assert answer.statements[1].text == "Owned by Example Pipe Line Co."


# The model reads the command (plan 2026-12-14-002, U2) -----------------------------------
# People write in their own words: the model says what is to be done with the set, as
# find_sections' `then`, and code builds the change from what the tool found.


@pytest.mark.parametrize(
    ("then", "select", "filter"),
    [
        ("filter", None, "set"),
        ("select", "replace", None),
        ("add", "add", None),
        ("narrow", "narrow", None),
        ("drop", "drop", None),
    ],
)
def test_then_is_the_change_and_ends_the_loop_with_one_model_call(world, then, select, filter):
    model = recording([("find_sections", {"state": "Oklahoma", "then": then})], WORKED_OUT)

    answer, out, _ = ask(world, model, "I'd like to see just the ones in Oklahoma", view=SEL)

    [statement] = answer.statements
    view = statement.view
    assert (view.told, view.select, view.filter) == (True, select, filter)
    assert view.section_ids == in_oklahoma(world)
    assert len(model.sent) == 1 and out["tools"] == ["find_sections"]


def test_a_greeting_and_the_place_on_the_screen_do_not_stop_a_filter(world):
    rule = {**where("owner", "is", "Sample Gas Co."), "then": "filter"}
    model = recording([("find_sections", rule)], WORKED_OUT)

    answer, _, _ = ask(world, model, "HI there, can you filter only Sample Gas Co. on the map")

    [statement] = answer.statements
    assert (statement.view.told, statement.view.filter) == (True, "set")
    assert [(s.filter, s.value) for s in statement.view.settings] == [("company", "Sample Gas Co.")]
    assert len(model.sent) == 1


def test_no_then_is_a_question_its_answer_stands_and_the_set_is_a_table(world):
    model = recording([("find_sections", {"state": "Oklahoma"})], WORKED_OUT)

    answer, _, _ = ask(world, model, "can you show only the ones in Oklahoma")

    assert [s.kind for s in answer.statements] == ["worked_out", "widget"]
    assert answer.statements[1].widget.sets["select"] == in_oklahoma(world)
    assert len(model.sent) == 2


def test_a_then_that_is_not_one_is_sent_back_to_the_model(world):
    model = recording(
        [("find_sections", {"state": "Oklahoma", "then": "colour"})],
        [("find_sections", {"state": "Oklahoma", "then": "select"})],
        WORKED_OUT,
    )

    answer, _, _ = ask(world, model, "select the ones in Oklahoma")

    assert answer.statements[0].view.select == "replace"
    assert "then: Input should be 'filter', 'select', 'add', 'narrow'" in model.sent[1]


def test_a_change_to_the_data_is_code_s_before_the_model_is_asked(world):
    # Its card (test_change.py) or its fixed line: never a selection the model guessed.
    s01, s02 = world["codes"]["s01"], world["codes"]["s02"]
    model = recording([("find_sections", {"state": "Oklahoma", "then": "add"})], WORKED_OUT)

    answer, out, _ = ask(world, model, "Add these to Example trunk line.", [s01, s02])

    assert all(s.view is None for s in answer.statements)
    assert model.sent == [] and out["tools"] == []


def test_every_change_to_the_view_names_the_network_it_was_asked_on(world):
    model = scripted([("find_sections", {"state": "Oklahoma", "then": "select"})], WORKED_OUT)

    told, _, _ = ask(world, model, "select the ones in Oklahoma")
    zoomed, _, _ = ask(world, scripted(), "zoom to the state of Oklahoma")
    cleared, _, _ = ask(world, scripted(), "clear the filters")

    for answer in (told, zoomed, cleared):
        assert answer.statements[0].view.network == "gas"


def test_the_model_is_told_to_say_then_and_that_a_question_has_none():
    from evals.replay import _schema
    from src.prompts.system import SYSTEM
    from src.tools.network import find_sections

    assert "call find_sections once with `then`" in SYSTEM
    assert "never say it cannot" in SYSTEM
    then = str(_schema(find_sections.tool_call_schema)["properties"]["then"])
    for word in ("filter", "select", "add", "narrow", "drop", "Leave out for a question"):
        assert word in then, word


@pytest.mark.parametrize(
    ("words", "rule", "then"),
    [
        ("add the sections in no pipeline in Ohio", {"in_line": False}, "add"),
        ("include those in Oklahoma", {"state": "Oklahoma"}, "add"),
        ("remove these from the selection", {"state": "Oklahoma"}, "drop"),
        ("take away those in no pipeline", {"in_line": False}, "drop"),
        ("remove the Alder pipeline from my selection", {"in_line": True}, "drop"),
        ("add the Alder pipeline to the selection", {"in_line": True}, "add"),
        (
            "drop the sections of the Alder pipeline from the selection",
            {"in_line": True},
            "drop",
        ),
    ],
)
def test_words_about_the_selection_are_never_read_as_a_change_to_a_pipeline(
    world, words, rule, then
):
    # Each was a change card or a refusal once code stopped reading select words (U2).
    model = recording([("find_sections", {**rule, "then": then})], WORKED_OUT)

    answer, _, _ = ask(world, model, words, view=SEL)

    [statement] = answer.statements
    assert statement.kind == "view_change" and statement.view.select == then
    assert len(model.sent) == 1


@pytest.mark.parametrize(
    "bounds",
    [[-96, 35, -97, 36], [-97, 36, -96, 35], [-200, 35, -96, 36], [-97, 35, -96, 95]],
)
def test_a_map_view_out_of_order_or_off_the_globe_is_refused(bounds):
    with pytest.raises(ValueError, match="west, south, east, north"):
        MapView(place=None, across_km=10, bounds=bounds)


def test_where_the_map_is_is_read_from_beside_the_question():
    from langchain_core.messages import HumanMessage

    from src.agent.question import question_of

    message = HumanMessage(
        content="what is here?",
        additional_kwargs={
            "question": {
                "words": "what is here?",
                "about": [],
                "network": "gas",
                "view": {"selected": 0, "filters": []},
            },
            "map_view": {"place": "Tulsa", "across_km": 40, "bounds": [-96, 36, -95, 37]},
        },
    )
    view = question_of(message).view
    assert view is not None and view.map_view is not None
    assert view.map_view.place == "Tulsa"


def test_an_answer_that_stands_alone_gains_no_button_and_no_drawing(world):
    help_alone = {"statements": [{"kind": "help", "topic": "capabilities", "text": ""}]}
    model = scripted([("find_sections", {"lacking": "owner"})], help_alone)

    answer, _, _ = ask(world, model, "What can you do?")

    assert [s.kind for s in answer.statements] == ["help"]


def test_a_map_view_off_the_globe_is_left_out_and_the_question_still_read():
    from langchain_core.messages import HumanMessage

    from src.agent.question import question_of

    message = HumanMessage(
        content="what is here?",
        additional_kwargs={
            "question": {
                "words": "what is here?",
                "about": [],
                "network": "gas",
                "view": {"selected": 0, "filters": []},
            },
            "map_view": {"place": None, "across_km": 9000, "bounds": [-250, 10, 40, 70]},
        },
    )
    question = question_of(message)
    assert question.words == "what is here?"
    assert question.view is not None and question.view.map_view is None


def test_a_told_set_found_beside_a_question_set_in_one_step_is_still_made(world):
    # The loop ends when any set is told (told_ends_the_loop), so the change is built
    # from the told one, not from the last set found.
    model = scripted(
        [
            ("find_sections", {"then": "select", "state": "Oklahoma"}),
            ("find_sections", {"in_line": False}),
        ],
        WORKED_OUT,
    )

    answer, _, _ = ask(world, model, "select the sections in Oklahoma")

    view = answer.statements[0].view
    assert answer.statements[0].kind == "view_change" and view.select == "replace"
    assert view.section_ids == in_oklahoma(world)
