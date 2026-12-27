from types import SimpleNamespace

from evals.cite.experiment import DATASET, feedback, sync_dataset
from evals.cite.run import load_cases
from evals.cite.score import score
from tests.cite.support import DEC_14
from tests.cite.test_graph import GOOD
from tests.cite.test_score import case, run_scripted

READ_DEC_14 = [("read_page", {"url": DEC_14})]


def scores(c, result, source):
    return {f["key"]: f["score"] for f in feedback(score(c, result, source))}


def test_a_good_run_scores_every_expectation(source):
    result = run_scripted(READ_DEC_14, [("propose_claim", GOOD)], "Done.")
    [c] = load_cases("sandoval_patoka")
    fb = scores(c, result, source)
    assert fb["no_fabrication"] == 1 and fb["no_forbidden"] == 1
    assert fb["required_claims"] == 1.0 and fb["gold_pages_read"] == 1.0
    assert fb["case_passed"] == 1


def test_not_reading_the_gold_page_scores_zero_without_failing_the_case(source):
    result = run_scripted([("propose_claim", GOOD)], "Done.") | {"pages_read": []}
    [c] = load_cases("sandoval_patoka")
    fb = scores(c, result, source)
    assert fb["gold_pages_read"] == 0.0 and fb["case_passed"] == 1


def test_a_claim_on_an_attribute_expected_unknown_lowers_its_score(source):
    result = run_scripted([("propose_claim", GOOD)], "Done.")
    c = case(expect_unknown=["Size", "LineType"])
    assert scores(c, result, source)["expected_unknowns"] == 0.5


class FakeClient:
    def __init__(self):
        self.examples, self.writes = [], []

    def has_dataset(self, dataset_name):
        return bool(self.examples) or ("create_dataset", dataset_name) in self.writes

    def create_dataset(self, dataset_name, description=""):
        self.writes.append(("create_dataset", dataset_name))

    def list_examples(self, dataset_name):
        return list(self.examples)

    def create_examples(self, dataset_name, examples):
        self.writes.append(("create", len(examples)))
        for e in examples:
            self.examples.append(SimpleNamespace(id=e["metadata"]["case"], **e))

    def update_example(self, example_id, inputs, outputs, metadata):
        self.writes.append(("update", example_id))

    def delete_example(self, example_id):
        self.writes.append(("delete", example_id))


def test_syncing_unchanged_cases_twice_writes_nothing_the_second_time():
    client = FakeClient()
    cases = load_cases()
    sync_dataset(client, cases)
    first = list(client.writes)
    assert ("create_dataset", DATASET) in first and ("create", len(cases)) in first
    sync_dataset(client, load_cases())
    assert client.writes == first


def test_syncing_after_a_case_was_removed_deletes_only_that_example():
    client = FakeClient()
    cases = load_cases()
    sync_dataset(client, cases)
    sync_dataset(client, cases[:-1])
    assert client.writes[-1] == ("delete", cases[-1]["id"])
