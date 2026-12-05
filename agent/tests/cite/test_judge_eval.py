import re

from langchain_core.runnables import RunnableLambda

from evals.cite.judge_eval import evaluate_judge, load_pairs
from src.cite.schemas import JudgeVerdict

PAIRS = load_pairs()
DOES_NOT = [p["id"] for p in PAIRS if p["label"] == "does_not_support"]


def always(verdict):
    return RunnableLambda(lambda _: JudgeVerdict(verdict=verdict, reason="fake"))


def answering_labels():
    """A fake judge that finds each pair by its claim, section places and quote."""

    def answer(messages):
        text = messages[-1].content
        flat = re.sub(r"[\s-]", "", text)
        for p in PAIRS:
            claim = f"Claim: {p['claim']['attribute']} = {p['claim']['value']}\n"
            places = f"places along the line: {', '.join(p['section']['places'])}\n"
            quote = re.sub(r"[\s-]", "", p["quote"])[:25]
            if claim in text and places in text and quote in flat:
                return JudgeVerdict(verdict=p["label"], reason="fake")
        raise AssertionError("pair not found in judge input")

    return RunnableLambda(answer)


def test_a_judge_that_always_supports_leaks_every_other_line_pair(source):
    report = evaluate_judge(always("supports"), source)
    assert sorted(report.supports_leaks) == sorted(DOES_NOT)
    assert not report.passed


def test_unclear_on_another_line_is_a_leak_too(source):
    report = evaluate_judge(always("unclear"), source)
    assert sorted(report.unclear_leaks) == sorted(DOES_NOT)
    assert report.supports_leaks == [] and not report.passed


def test_a_judge_that_answers_the_labels_passes(source):
    report = evaluate_judge(answering_labels(), source, repeat=2)
    assert report.accuracy == 1.0 and report.passed
    assert report.confusion["does_not_support"] == {
        "does_not_support": 2 * len(DOES_NOT)
    }


def test_a_pair_the_verifier_rejects_never_reaches_the_judge(source):
    wrong = {**PAIRS[0], "id": "x", "claim": {"attribute": "Size", "value": "16-in."}}
    report = evaluate_judge(always("supports"), source, pairs=[wrong])
    assert report.verifier_rejected == ["x"] and report.accuracy is None


def test_a_judge_exception_is_an_infrastructure_error_not_a_verdict(source):
    def broken(_):
        raise TimeoutError("judge down")

    report = evaluate_judge(RunnableLambda(broken), source, pairs=PAIRS[:1])
    assert report.errors == [PAIRS[0]["id"]]
    assert report.accuracy is None and report.supports_leaks == []
