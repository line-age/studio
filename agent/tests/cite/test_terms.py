import pytest

from src.cite.terms import InvalidSection, load_section, search_terms
from tests.cite.support import VOCAB, section


def prepare(raw):
    s = load_section(raw, VOCAB)
    return s, search_terms(s, VOCAB)


def test_sample_section_terms():
    s, terms = prepare(section(states=["Illinois"], line_type="Crude"))
    assert (s.states, s.line_type) == (["IL"], "crude oil")
    assert terms.states == {"IL": ["Illinois", "Ill."]}
    assert terms.names[:2] == ["Illinois Pipe Line", "Illinois Pipeline"]
    assert terms.map_year == 1941 and terms.window is None


def test_place_variants_by_rule():
    _, terms = prepare(section(places=["East St. Louis", "Lima"], states=["IL", "OH"]))
    assert terms.places["East St. Louis"] == [
        "East St. Louis",
        "East Saint Louis",
        "East St Louis",
    ]


def test_section_without_places_runs_on_name_and_states_with_low_confidence():
    _, terms = prepare(section(places=[]))
    assert terms.flags == ["low_confidence_no_places"]


@pytest.mark.parametrize(
    ("overrides", "reason"),
    [
        (
            {"places": [], "name": None, "states": []},
            "place names, a line name or states",
        ),
        ({"observations": []}, "observations"),
        ({"states": ["Atlantis"]}, "unknown state"),
        ({"places_given": ["Vandalia"]}, "places_given not in places"),
        ({"attributes": []}, "at least one"),
        ({"ruled_out": [{"attribute": "Size", "value": "big"}]}, "ruled_out.0"),
        ({"search_window": {"from": 1941, "to": 1939}}, "from is after to"),
    ],
)
def test_invalid_sections(overrides, reason):
    with pytest.raises(InvalidSection, match=reason):
        load_section(section(**overrides), VOCAB)


def test_the_search_window_is_kept_as_the_person_gave_it():
    _, terms = prepare(
        section(observations=[{"year": 1940}], search_window={"from": 1937, "to": 1945})
    )
    assert terms.window == (1937, 1945) and terms.flags == []


def test_only_the_asked_attributes_are_kept_and_ruled_out_values_are_normalized():
    s, _ = prepare(
        section(
            attributes=["Size", "Ownership"],
            ruled_out=[{"attribute": "Size", "value": "ten-inch"}],
        )
    )
    assert s.attributes == ["Ownership", "Size"]
    assert s.ruled_out[0].normalized == {"inches": 10.0}
