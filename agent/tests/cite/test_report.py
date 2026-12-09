from evals.cite.report import diff, gate, load_gate

RULES = load_gate()


def repeat(passed=True, fabricated=0, forbidden=0, status="ok"):
    return {
        "status": status,
        "passed": passed,
        "fabricated": fabricated,
        "forbidden": forbidden,
    }


def e2e(*repeats, reviewed=True):
    passes = sum(r["passed"] for r in repeats)
    return {
        "layers": {
            "e2e": {
                "cases": {
                    "c1": {
                        "reviewed": reviewed,
                        "repeats": list(repeats),
                        "pass_rate": passes / len(repeats),
                    }
                }
            }
        }
    }


def test_a_fabrication_in_any_repeat_fails_the_gate_and_names_the_repeat():
    report = e2e(repeat(), repeat(), repeat(passed=False, fabricated=1))
    assert gate(report, RULES) == ["e2e c1 repeat 3: 1 fabricated"]


def test_fabrication_is_gated_even_before_labels_are_reviewed():
    report = e2e(repeat(passed=False, fabricated=2), reviewed=False)
    assert gate(report, RULES) == ["e2e c1 repeat 1: 2 fabricated"]


def test_label_based_failures_wait_for_a_reviewed_case():
    report = e2e(repeat(passed=False, forbidden=1), reviewed=False)
    assert gate(report, RULES) == []
    report = e2e(repeat(passed=False, forbidden=1))
    assert gate(report, RULES) == [
        "e2e c1 repeat 1: 1 forbidden",
        "e2e c1: passed 0 of 1 repeats",
    ]


def test_a_drop_from_3_of_3_to_2_of_3_is_within_noise():
    before = e2e(repeat(), repeat(), repeat())
    after = e2e(repeat(), repeat(passed=False), repeat())
    assert diff(after, before) == ["within noise: e2e c1 passed 2/3 (was 3/3)"]


def test_a_new_forbidden_claim_is_a_change_regardless_of_noise():
    before = e2e(repeat(), repeat(), repeat())
    after = e2e(repeat(), repeat(passed=False, forbidden=1), repeat())
    assert diff(after, before) == [
        "CHANGE: e2e c1 forbidden claims 1 (was 0)",
        "within noise: e2e c1 passed 2/3 (was 3/3)",
    ]


def test_without_a_previous_report_the_diff_says_so():
    assert diff(e2e(repeat()), None) == ["no previous report to compare with"]
