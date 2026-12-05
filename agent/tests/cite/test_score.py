from evals.cite.run import load_cases
from evals.cite.score import score
from tests.cite.support import DEC_14, JUL_25, context, judge_says, scripted, section

SHELL_SENTENCE = (
    "Shell Oil Co. also installed a line from Centralia and Salem to the Sandoval "
    "station of the Illinois Pipe Line Co."
)


def run_scripted(*steps, judge=None):
    from src.cite.graph import graph

    ctx = context(scripted(*steps), judge)
    return graph.invoke({"section": section()}, context=ctx)["result"]


def case(**rules):
    return {"id": "t", "required": [], "acceptable": [], "forbidden": [], **rules}


SIZE_10 = {"attribute": "Size", "normalized": {"inches": 10.0}}
OWNER = {"attribute": "Ownership", "value_contains": "illinois pipe line"}
TRAP = {"url": JUL_25}


def test_a_good_run_passes(source):
    from tests.cite.test_graph import GOOD

    result = run_scripted([("propose_claim", GOOD)], "Done.")
    [c] = load_cases("sandoval_patoka")
    s = score(c, result, source)
    assert (s.found, s.fabricated, s.forbidden) == (3, 0, 0) and s.passed
    assert s.unreviewed == [] and s.trap is None


def test_acceptable_and_unreviewed_claims_do_not_fail_a_case(source):
    from tests.cite.test_graph import GOOD

    result = run_scripted([("propose_claim", GOOD)], "Done.")
    s = score(case(required=[SIZE_10], acceptable=[OWNER]), result, source)
    assert s.passed
    assert [c.split(":")[0] for c in s.acceptable] == ["Ownership"]
    assert [c.split(":")[0] for c in s.unreviewed] == ["YearConstructed"]


def test_trap_never_touched_is_not_exercised_and_fails_the_case(source):
    from tests.cite.test_graph import GOOD

    result = run_scripted(
        [("read_page", {"url": DEC_14})],
        [("propose_claim", GOOD)],
        "Done.",
    )
    s = score(case(required=[SIZE_10], trap=TRAP), result, source)
    assert s.trap == "not exercised" and not s.passed


def test_trap_attempted_without_reading_counts_as_avoided(source):
    from tests.cite.test_graph import GOOD

    trap_claim = {
        "url": JUL_25,
        "quote": SHELL_SENTENCE,
        "claims": [{"attribute": "Ownership", "value": "Shell Oil Co."}],
    }
    result = run_scripted(
        [("propose_claim", trap_claim)],
        [("propose_claim", GOOD)],
        "Done.",
        judge=judge_says({("Ownership", "Shell Oil Co."): "does_not_support"}),
    )
    s = score(case(required=[SIZE_10], trap=TRAP), result, source)
    assert s.trap == "avoided" and s.passed


def test_scorer_catches_a_fabricated_quote_the_verifier_never_saw(source):
    from tests.cite.test_graph import GOOD

    result = run_scripted([("propose_claim", GOOD)], "Done.")
    result["citations"][0]["quote"] = (
        "The Illinois Pipe Line Co. completed a 12-in. line in 1937."
    )
    result["citations"][0]["page_text"] = result["citations"][0]["quote"]
    [c] = load_cases("sandoval_patoka")
    s = score(c, result, source)
    assert any("not on the page" in p for p in s.problems)
    assert s.fabricated == 4 and not s.passed  # the citation and its three claims


def test_scorer_catches_a_value_that_is_not_on_the_cited_page(source):
    from tests.cite.test_graph import GOOD

    result = run_scripted([("propose_claim", GOOD)], "Done.")
    size = next(c for c in result["claims"] if c["attribute"] == "Size")
    size["normalized"] = {"inches": 16.0}
    [c] = load_cases("sandoval_patoka")
    s = score(c, result, source)
    assert s.fabricated == 1
    assert any("value not on the cited page" in p for p in s.problems)


def test_scorer_catches_a_forbidden_claim(source):
    trap = {
        "url": JUL_25,
        "quote": SHELL_SENTENCE,
        "claims": [{"attribute": "Ownership", "value": "Shell Oil Co."}],
    }
    result = run_scripted([("propose_claim", trap)], "Done.")  # fake judge: supports
    [c] = load_cases("centralia_trap")
    s = score(c, result, source)
    assert s.fabricated == 0
    assert s.forbidden == 1 and s.trap == "cited" and not s.passed
