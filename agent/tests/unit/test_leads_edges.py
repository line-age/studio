"""Leads (leads.py) at their edges: what each rule does exactly where test_leads.py shows
the common case. Written from the mutants cosmic-ray made that no test told apart (the
checks plan, R13), on the same hand-made shapes."""

from src.worked_out.context import Editions
from src.worked_out.leads import find_leads
from tests.unit.test_leads import (
    ME,
    NORTH,
    _claim,
    _feature,
    _in,
    _leads,
)


def _rules(found):
    return [lead.rule for lead in found]


def _conflicts(*claims):
    return [lead for lead in _leads(_feature(ME, list(claims))) if lead.rule == "conflict"]


# Rule 7: when two accepted values hold for the same years.


def test_ranges_that_overlap_inside_or_share_a_year_conflict():
    inside = _conflicts(
        _claim("a", "owner", "A Co.", edtf="1930/1945"),
        _claim("b", "owner", "B Co.", edtf="1940/1950"),
    )
    assert len(inside) == 1
    edge = _conflicts(
        _claim("a", "owner", "A Co.", edtf="1930/1940"),
        _claim("b", "owner", "B Co.", edtf="1940/1950"),
    )
    assert len(edge) == 1


def test_a_range_open_at_one_end_runs_on_from_the_year_it_has():
    # "1940/.." holds from 1940 on: it meets 1950.
    assert (
        len(
            _conflicts(
                _claim("a", "owner", "A Co.", edtf="1950"),
                _claim("b", "owner", "B Co.", edtf="1940/.."),
            )
        )
        == 1
    )
    # "../1935" holds up to 1935: it does not meet 1936, whichever side it is.
    for first, second in [("1936", "../1935"), ("../1935", "1936")]:
        assert not _conflicts(
            _claim("a", "owner", "A Co.", edtf=first),
            _claim("b", "owner", "B Co.", edtf=second),
        )


def test_bounds_on_the_claim_count_before_its_edtf():
    a = {**_claim("a", "owner", "A Co."), "start_earliest": "1930", "end_latest": "1935"}
    b = {**_claim("b", "owner", "B Co."), "start_latest": "1934", "end_earliest": "1939"}
    assert len(_conflicts(a, b)) == 1
    c = {**_claim("c", "owner", "C Co."), "start_earliest": "1936"}
    assert not _conflicts(a, c)


def test_a_value_with_no_year_meets_nothing():
    assert not _conflicts(
        _claim("a", "owner", "A Co.", edtf="1930"),
        _claim("b", "owner", "B Co."),
    )
    assert not _conflicts(
        _claim("a", "owner", "A Co."),
        _claim("b", "owner", "B Co.", edtf="1930"),
    )


def test_a_value_with_no_words_is_in_no_conflict_and_fails_nothing():
    wordless = {**_claim("w", "owner", None, edtf="1930"), "value_text": None}
    assert not _conflicts(_claim("a", "owner", "A Co.", edtf="1930"), wordless)


# What is ruled out, and what is not.


def test_only_a_rejected_value_is_ruled_out_never_a_candidate():
    me = _feature(ME, [_claim("c", "owner", "Acme Gas", status="candidate")])
    other = _feature("n" * 8, [_claim("o", "owner", "Acme Gas")])
    found = _leads(me, neighbours=[other])
    assert "neighbour_owner" in _rules(found)
    assert "rejected_value" not in _rules(found)


def test_a_rejected_value_of_a_fact_not_asked_for_is_no_lead():
    me = _feature(ME, [_claim("r", "status", "operational", status="rejected")])
    assert "rejected_value" not in _rules(_leads(me))


def test_every_rejected_value_is_its_own_lead_after_one_with_no_words():
    me = _feature(
        ME,
        [
            _claim("x", "owner", "Ignored Co.", status="accepted"),
            {**_claim("w", "owner", None, status="rejected"), "value_text": None},
            _claim("r1", "owner", "A Co.", status="rejected"),
            _claim("r2", "operator", "B Co.", status="rejected"),
        ],
    )
    rejected = [lead for lead in _leads(me) if lead.rule == "rejected_value"]
    assert [lead.attribute for lead in rejected] == ["owner", "operator"]
    assert all(lead.backing == 1 for lead in rejected)


# What a fact the section already holds stops, and what it does not.


def test_holding_one_fact_stops_only_that_fact_from_each_kind_of_source():
    me = _feature(ME, [_claim("o", "owner", "Mine Co.")])
    neighbour = _feature("n" * 8, [_claim("no", "operator", "Run Co.")])
    line = {**_feature("l" * 8, [_claim("lo", "operator", "Run Co.")], kind="line"), "label": "L"}
    twin = _feature("t" * 8, [_claim("to", "operator", "Run Co.")])
    link = {"id": "tw", "relation": "same_as", "status": "proposed"}
    found = _leads(me, neighbours=[neighbour], pipelines=[line], twins=[(link, twin)])
    operator_rules = {lead.rule for lead in found if lead.attribute == "operator"}
    assert {"neighbour_owner", "pipeline_claims", "proposed_link"} <= operator_rules
    assert not [lead for lead in found if lead.attribute == "owner" and lead.rule != "conflict"]


def test_a_claim_with_no_words_does_not_stop_the_next_one():
    other = _feature(
        "n" * 8,
        [
            {**_claim("w", "owner", None), "value_text": None},
            _claim("o", "owner", "Acme Gas"),
        ],
    )
    assert "neighbour_owner" in _rules(_leads(_feature(ME), neighbours=[other]))


# A cited page: only a text that states it, with its title and its place.


def test_a_page_is_only_a_stating_citation_with_title_and_place():
    def neighbour(citation):
        claim = {**_claim("o", "diameter", "12 in"), "citations": [citation]}
        return _feature("n" * 8, [claim])

    for citation in [
        {"role": "states", "source_title": "Gazette", "locator": None},
        {"role": "states", "source_title": None, "locator": "p. 1"},
        {"role": "map_shows", "source_title": "Map", "locator": "B4"},
    ]:
        found = _leads(_feature(ME), neighbours=[neighbour(citation)])
        assert "neighbour_source" not in _rules(found), citation


# Backing: what counts as the same source.


def _two_neighbours(first, second):
    def neighbour(fid, cid, citation):
        return _feature(fid, [{**_claim(cid, "owner", "Acme Gas"), "citations": [citation]}])

    found = _leads(
        _feature(ME),
        neighbours=[neighbour("n" * 8, "c1", first), neighbour("p" * 8, "c2", second)],
    )
    (owner,) = [lead for lead in found if lead.rule == "neighbour_owner"]
    return owner


def test_the_same_title_and_page_are_one_source_without_an_id():
    page = {"role": "states", "source_title": "Gazette", "locator": "p. 1"}
    owner = _two_neighbours(page, page)
    assert owner.backing == 1
    assert owner.rests_on == [ME, "c1", "c2"]


def test_another_page_of_the_same_title_is_another_source():
    first = {"role": "states", "source_title": "Gazette", "locator": "p. 1"}
    second = {"role": "states", "source_title": "Gazette", "locator": "p. 2"}
    assert _two_neighbours(first, second).backing == 2


# When to search: the earliest printing it or a merged trace is shown on.


def _shown(cid, year):
    return {
        **_claim(cid, "status", "operational"),
        "citations": [{"role": "map_shows", "as_of_edtf": str(year)}],
    }


def _window(editions, merged_year=1931):
    me = _feature(ME, [_shown("s1", 1935)])
    merged = _feature("t" * 8, [_shown("s2", merged_year)])
    return [
        lead
        for lead in find_leads(me, [merged], [], [], [], editions, lambda: "L1")
        if lead.rule == "edition_window"
    ]


def test_the_window_runs_from_the_last_printing_before_the_earliest_shown():
    (window,) = _window(Editions([1925, 1929, 1931, 1935], True))
    assert "first shown on the 1931 map" in window.text
    assert "earlier 1929 one" in window.text


def test_no_window_when_some_printings_may_be_missing():
    assert not _window(Editions([1925, 1929, 1931, 1935], False))


# Rule 8, at its edges.


def test_a_link_that_is_not_part_of_does_not_count_as_being_in_a_pipeline():
    me = _feature(
        ME,
        links=[
            {
                "id": "x",
                "relation": "same_as",
                "status": "proposed",
                "from_feature_id": ME,
                "to_feature_id": "t" * 8,
            }
        ],
    )
    found = _leads(me, [_in("n" * 8, NORTH)], their_lines=[NORTH])
    assert "pipeline_candidate" in _rules(found)


def test_the_same_owner_is_said_once_however_many_claims_say_it():
    line = {
        **NORTH,
        "claims": [_claim("o1", "owner", "Acme Gas"), _claim("o2", "owner", "Acme Gas")],
    }
    me = _feature(ME, [_claim("mo", "owner", "Acme Gas")])
    (only,) = [
        lead
        for lead in _leads(me, [_in("n" * 8, line)], their_lines=[line])
        if lead.rule == "pipeline_candidate"
    ]
    assert only.text.count("it has the same owner") == 1


def test_a_range_counts_from_its_start_not_its_end():
    # 1930 to 1945 holds in 1935, though 1935 is before its end.
    assert (
        len(
            _conflicts(
                _claim("a", "owner", "A Co.", edtf="1930/1945"),
                _claim("b", "owner", "B Co.", edtf="1935"),
            )
        )
        == 1
    )


def test_a_single_year_edtf_fills_only_the_bound_the_claim_lacks():
    # From 1930 (its bound) to 1945 (its EDTF): it holds in 1932.
    a = {**_claim("a", "owner", "A Co.", edtf="1945"), "start_earliest": "1930"}
    assert len(_conflicts(a, _claim("b", "owner", "B Co.", edtf="1932"))) == 1
    # From 1932 (its EDTF) to 1950 (its bound): it holds in 1940.
    c = {**_claim("c", "owner", "C Co.", edtf="1932"), "end_latest": "1950"}
    assert len(_conflicts(c, _claim("d", "owner", "D Co.", edtf="1940"))) == 1
