"""Flags (src/agent/flags.py): what code noticed in a turn and could not handle, kept in
a log and on the traced run. A flag never changes an answer and holds codes and ids
only. Each test runs the graph on the small invented world with a scripted model."""

import ast
import json
from pathlib import Path

import pytest
from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.memory import InMemorySaver

from evals.world import FakeCite, FakeStore, load_world
from src.agent import flags
from src.agent.graph import build_graph
from src.answer.render import FIXED_LINES
from src.config import FLAGS_LOG, _flags_log
from tests.support import scripted, studio_message

SRC = Path(__file__).resolve().parents[2] / "src"
WORDS = "Who traced these sections, please?"


@pytest.fixture
def world():
    return load_world("small")


@pytest.fixture
def log(tmp_path):
    return tmp_path / "flags" / "flags.jsonl"


def draft(kind, **more):
    return {"statements": [{"kind": kind, "text": "", "refs": [], **more}]}


def request(section_id, attribute="owner", **steer):
    statement = {
        "kind": "citation_request",
        "text": "",
        "refs": [{"key": "f1", "type": "feature", "id": section_id}],
        "attribute": attribute,
        **steer,
    }
    return {"statements": [statement]}


class Chat:
    def __init__(self, world, log, *steps, cite=None):
        self.graph = build_graph(
            store=FakeStore(world).client(),
            model=scripted(*steps),
            cite=cite if cite is not None else FakeCite(),
            writer=None,
            cite_poll=0,
            flags_log=log,
        )
        self.graph.checkpointer = InMemorySaver()
        self.n = 0

    def ask(self, words, about=(), action=None):
        self.n += 1
        question = {"words": words, "about": [{"kind": "section", "id": i} for i in about]}
        if action:
            question["action"] = action
        message = studio_message(words, question, id=f"q{self.n}")
        config: RunnableConfig = {"configurable": {"thread_id": "t1"}, "recursion_limit": 200}
        return self.graph.invoke({"messages": [message]}, config)


def logged(log):
    return [json.loads(line) for line in log.read_text().splitlines()] if log.exists() else []


def test_something_not_implemented_is_flagged_with_its_topic_and_the_turns_ids(world, log):
    s01, s02 = world["codes"]["s01"], world["codes"]["s02"]
    out = Chat(world, log, draft("not_implemented", topic="tracer")).ask(WORDS, [s01, s02])
    # The person reads the same fixed line as without flags.
    assert out["answer"]["statements"][0]["text"] == FIXED_LINES["not_implemented_tracer"]
    [entry] = logged(log)
    assert entry | {"at": None} == {
        "at": None,
        "kind": "not_implemented",
        "code": "tracer",
        "thread": "t1",
        "question": "q1",
        "attached": [s01, s02],
    }
    assert out["flags"] == [{"kind": "not_implemented", "code": "tracer"}]


def test_a_flag_never_holds_the_persons_words(world, log):
    s01 = world["codes"]["s01"]
    Chat(world, log, draft("not_implemented", topic="tracer")).ask(WORDS, [s01])
    assert "traced these" not in log.read_text()


def test_a_value_with_no_clear_source_is_flagged_and_still_answered(world, log):
    text = "Example trunk line is first shown on the 1932 map."
    out = Chat(world, log, draft("answer", text=text)).ask("When?", [world["codes"]["s07"]])
    [statement] = out["answer"]["statements"]
    assert statement["text"] == text
    assert not any(piece["sources"] for line in statement["lines"] for piece in line["pieces"])
    assert out["flags"] == [{"kind": "source", "code": "unclear", "count": 1}]


def test_a_refusal_and_a_failure_are_flagged_with_their_lines_key(world, log):
    chat = Chat(world, log, draft("refusal", topic="background"))
    chat.ask("What do you know about pipelines in general?")
    s02 = world["codes"]["s02"]
    bad = draft("answer", text="It is 99 miles long.")
    out = Chat(world, log, bad, bad).ask("How long is it?", [s02])
    assert out["answer"]["statements"][0]["kind"] == "failure"
    codes = [(e["kind"], e["code"]) for e in logged(log)]
    assert ("refusal", "background") in codes
    assert ("failure", "check_failed") in codes


def test_a_draft_sent_back_is_flagged_by_its_check_even_when_the_retry_passes(world, log):
    s02 = world["codes"]["s02"]
    bad = draft("answer", text="It is 99 miles long.")
    good = draft("not_implemented", topic="tracer")
    out = Chat(world, log, bad, good).ask("How long is it?", [s02])
    assert out["answer"]["statements"][0]["kind"] == "not_implemented"
    assert {"kind": "blocked", "code": "number_not_read", "attempt": 1} in out["flags"]
    # The draft itself, kept in the state for traces, never goes into a flag.
    assert "99" not in log.read_text()


def test_a_search_request_turned_away_is_flagged(world, log):
    s01 = world["codes"]["s01"]
    chat = Chat(world, log, request(s01, attribute="operator", places=["Sampleton"]))
    chat.ask("Find who operated it, through Sampleton.", [s01])
    assert ("search_refused", "not_implemented") in [(e["kind"], e["code"]) for e in logged(log)]


def press_search(chat, out):
    offer = next(s for s in out["answer"]["statements"] if s["kind"] == "search_offer")
    return chat.ask("Search", action={"kind": "search", "offer": offer["search"]["id"]})


def test_a_search_that_found_nothing_flags_how_it_ended_and_each_dropped_claim(world, log):
    s01 = world["codes"]["s01"]
    chat = Chat(world, log, request(s01, places=["Sampleton"]), cite=FakeCite("nothing_found"))
    out = press_search(chat, chat.ask("Find the owner, through Sampleton.", [s01]))
    noted = [(f["kind"], f["code"]) for f in out["flags"]]
    assert ("search_ended", "nothing_found") in noted
    assert ("cite_attempt", "judge") in noted
    attempt = next(f for f in out["flags"] if f["kind"] == "cite_attempt")
    assert set(attempt) == {"kind", "code", "site"}


def test_a_search_that_found_something_flags_nothing_about_how_it_ended(world, log):
    s01 = world["codes"]["s01"]
    chat = Chat(world, log, request(s01, places=["Sampleton"]), cite=FakeCite("owner_found"))
    out = press_search(chat, chat.ask("Find the owner, through Sampleton.", [s01]))
    assert not [f for f in out["flags"] if f["kind"] == "search_ended"]


def test_a_search_that_could_not_run_is_flagged_as_failed(world, log):
    s01 = world["codes"]["s01"]
    chat = Chat(world, log, request(s01, places=["Sampleton"]), cite=FakeCite(unreachable=True))
    out = press_search(chat, chat.ask("Find the owner, through Sampleton.", [s01]))
    assert {"kind": "search_ended", "code": "failed"} in out["flags"]


def test_a_search_that_could_not_start_is_flagged_once(world, log, monkeypatch):
    monkeypatch.setattr("src.agent.nodes.cite.LONGEST_WAIT", 0)
    s01, cite = world["codes"]["s01"], FakeCite("owner_found")
    chat = Chat(world, log, request(s01, places=["Sampleton"]), cite=cite)
    out = chat.ask("Find the owner, through Sampleton.", [s01])
    cite.busy = True
    out = press_search(chat, out)
    assert out["cite_job"] is None
    assert out["flags"] == [{"kind": "search_refused", "code": "busy"}]
    assert [(e["kind"], e["code"], e["question"]) for e in logged(log)] == [
        ("search_refused", "busy", "q2")
    ]


def test_a_search_is_logged_once_with_the_press_that_started_it(world, log):
    s01 = world["codes"]["s01"]
    chat = Chat(world, log, request(s01, places=["Sampleton"]), cite=FakeCite("nothing_found"))
    out = press_search(chat, chat.ask("Find the owner, through Sampleton.", [s01]))
    ended = [e for e in logged(log) if e["kind"] == "search_ended"]
    assert [(e["code"], e["question"], e["thread"]) for e in ended] == [
        ("nothing_found", "q2", "t1")
    ]
    assert len(logged(log)) == len(out["flags"])


@pytest.mark.parametrize(
    "action",
    [
        {"kind": "propose", "finding": "F9"},
        {"kind": "search", "offer": "gone"},
        {"kind": "outcome", "offer": "gone", "state": "done"},
        {"kind": "way", "offer": "gone"},
    ],
    ids=lambda action: action["kind"],
)
def test_a_press_on_a_card_that_is_gone_is_flagged_once(world, log, action):
    out = Chat(world, log).ask("Pressed", action=action)
    [flagged] = out["flags"]
    assert flagged["kind"] == "refusal"
    [entry] = logged(log)
    assert (entry["kind"], entry["code"], entry["question"]) == ("refusal", flagged["code"], "q1")


def test_a_message_the_guardrails_turn_away_is_flagged_once(world, log):
    out = Chat(world, log).ask("   ")
    assert [(f["kind"], f["code"]) for f in out["flags"]] == [
        (e["kind"], e["code"]) for e in logged(log)
    ]
    assert ("blocked", "question_refused") in [(f["kind"], f["code"]) for f in out["flags"]]


def test_starting_fresh_flags_nothing(world, log):
    out = Chat(world, log).ask("Start fresh", action={"kind": "fresh_start"})
    assert out["flags"] == []
    assert logged(log) == []


def test_a_turn_with_nothing_to_flag_writes_nothing_and_the_next_question_starts_clean(world, log):
    s01 = world["codes"]["s01"]
    chat = Chat(world, log, draft("not_implemented", topic="tracer"), draft("greeting"))
    chat.ask(WORDS, [s01])
    out = chat.ask("Hello")
    assert out["flags"] == []
    assert len(logged(log)) == 1


def test_tests_and_evals_keep_no_log(world, tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    graph = build_graph(
        store=FakeStore(world).client(), model=scripted(draft("not_implemented", topic="help"))
    )
    message = studio_message("What is a pig?", {"words": "What is a pig?"}, id="q1")
    out = graph.invoke({"messages": [message]})
    assert out["flags"] == [{"kind": "not_implemented", "code": "help"}]
    assert not FLAGS_LOG.exists() or "What is a pig" not in FLAGS_LOG.read_text()
    assert list(tmp_path.iterdir()) == []


def test_a_log_that_cannot_be_written_never_stops_the_answer(world, tmp_path):
    blocker = tmp_path / "a-file"
    blocker.write_text("")
    chat = Chat(world, blocker / "flags.jsonl", draft("not_implemented", topic="tracer"))
    out = chat.ask(WORDS)
    assert out["answer"]["statements"][0]["kind"] == "not_implemented"


def test_flags_that_cannot_be_recorded_never_cost_the_answer(world, log, monkeypatch):
    def broken(_):
        raise RuntimeError("tracing is down")

    monkeypatch.setattr(flags, "tag_run", broken)
    out = Chat(world, log, draft("not_implemented", topic="tracer")).ask(WORDS)
    assert out["answer"]["statements"][0]["kind"] == "not_implemented"
    assert out["flags"] == [{"kind": "not_implemented", "code": "tracer"}]


def test_a_search_turn_is_tagged_once_when_it_ends(world, log, monkeypatch):
    s01, tagged = world["codes"]["s01"], []
    chat = Chat(world, log, request(s01, places=["Sampleton"]), cite=FakeCite("nothing_found"))
    offered = chat.ask("Find the owner, through Sampleton.", [s01])
    monkeypatch.setattr(flags, "tag_run", tagged.append)
    out = press_search(chat, offered)
    assert [found for found in tagged if found] == [out["flags"]]


def test_a_traced_run_gets_the_flags_as_tags_and_metadata(monkeypatch):
    class Run:
        def __init__(self):
            self.tags: list[str] = []
            self.metadata: dict = {}

        def add_tags(self, tags):
            self.tags = [*self.tags, *tags]

        def add_metadata(self, metadata):
            self.metadata = {**self.metadata, **metadata}

    run = Run()
    monkeypatch.setattr("langsmith.run_helpers.get_current_run_tree", lambda: run)
    noted = [flags.flag("not_implemented", "tracer"), flags.flag("blocked", "slot", attempt=1)]
    flags.tag_run(noted)
    assert run.tags == ["flag:blocked:slot", "flag:not_implemented:tracer"]
    assert run.metadata == {"flags": noted}


def test_with_no_traced_run_tagging_does_nothing(monkeypatch):
    monkeypatch.setattr("langsmith.run_helpers.get_current_run_tree", lambda: None)
    flags.tag_run([flags.flag("not_implemented", "tracer")])


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        ("", FLAGS_LOG),
        ("off", None),
        ("OFF ", None),
        ("/var/x/flags.jsonl", Path("/var/x/flags.jsonl")),
    ],
)
def test_the_log_is_in_the_agents_folder_unless_moved_or_turned_off(value, expected):
    assert _flags_log(value) == expected


def _messages(path: Path) -> list[str]:
    """Every failure sentence a check can write, with each value as {}."""

    def text(node):
        if isinstance(node, ast.Constant) and isinstance(node.value, str):
            return node.value
        if isinstance(node, ast.JoinedStr):
            return "".join(
                str(v.value) if isinstance(v, ast.Constant) else "{}" for v in node.values
            )
        return None

    out = []
    for node in ast.walk(ast.parse(path.read_text())):
        if isinstance(node, ast.Call) and node.args:
            name = getattr(node.func, "attr", None) or getattr(node.func, "id", None)
            if name in ("append", "Unfillable"):
                out.append(text(node.args[0]))
        if isinstance(node, ast.Return) and isinstance(node.value, ast.List) and node.value.elts:
            out.append(text(node.value.elts[0]))
    return [m for m in out if m]


@pytest.mark.parametrize("module", ["answer/grounding.py", "answer/render.py", "answer/prose.py"])
def test_every_failure_a_check_can_write_has_a_code(module):
    # A step line in render.py is appended too; it is not a failure.
    messages = [m for m in _messages(SRC / module) if not m.startswith("Said who traced")]
    assert messages
    unknown = [m for m in messages if flags.blocked_code(m) == "other"]
    assert unknown == []


@pytest.mark.parametrize(
    "problem",
    [
        "the question is not one Studio sends: bad",
        "the question is longer than 2000 characters",
        "the question has no words",
        "no message to answer",
        "the question names no network store has: 'steam'",
        "12 things attached, over 10",
        "no answer in the required shape",
        "the answer could not be checked: KeyError",
        "the answer was cut off at the output limit (max_tokens)",
        "the run failed: APIError: boom",
    ],
)
def test_every_failure_the_answer_node_writes_has_a_code(problem):
    assert flags.blocked_code(problem) != "other"


@pytest.mark.parametrize(
    ("problem", "code"),
    [
        ("statement 1: 1931 is only in the person's question: nothing", "only_asked"),
        ("statement 1: 16 in was read of something else, not of it", "value_of_another"),
        ("statement 1: A was read as the owner, not the operator", "value_as_another_fact"),
        ("statement 1: the size 41 in is in nothing that was read", "number_not_read"),
    ],
)
def test_a_value_put_in_the_wrong_place_has_its_own_code(problem, code):
    assert flags.blocked_code(problem) == code


def test_a_sentence_the_table_does_not_know_is_counted_as_other():
    assert flags.blocked_code("something new went wrong") == "other"


def test_the_report_counts_flags_most_often_first_with_the_sites_of_dropped_claims(tmp_path):
    from datetime import UTC, datetime, timedelta

    from src.agent import flags_report

    now = datetime.now(UTC)
    old = (now - timedelta(days=30)).isoformat()
    recent = now.isoformat()
    log = tmp_path / "flags.jsonl"
    rows = [
        {
            "at": recent,
            "thread": "t",
            "question": "q1",
            "kind": "not_implemented",
            "code": "tracer",
        },
        {
            "at": recent,
            "thread": "t",
            "question": "q2",
            "kind": "not_implemented",
            "code": "tracer",
        },
        {
            "at": recent,
            "thread": "t",
            "question": "q3",
            "kind": "cite_attempt",
            "code": "judge",
            "site": "example.org",
        },
        {"at": old, "thread": "t", "question": "q0", "kind": "blocked", "code": "slot"},
    ]
    log.write_text("\n".join(json.dumps(r) for r in rows) + "\nnot a flag\n")
    since = now - timedelta(days=7)
    text = flags_report.report(flags_report.read(log, since), since, now)
    lines = text.splitlines()
    assert lines[0].endswith("3 in 3 turns")
    assert lines[1].split() == ["not_implemented/tracer", "2"]
    assert lines[2].split() == ["cite_attempt/judge", "1", "example.org", "1"]
    assert "blocked/slot" not in text


def test_the_report_says_when_nothing_was_flagged(tmp_path):
    from datetime import UTC, datetime

    from src.agent import flags_report

    now = datetime.now(UTC)
    assert flags_report.report([], now, now).endswith("Nothing was flagged.")
    assert flags_report.read(tmp_path / "none.jsonl", now) == []


def test_the_report_is_run_on_the_log_named_or_refuses_when_flags_are_off(
    tmp_path, capsys, monkeypatch
):
    from src.agent import flags_report

    log = tmp_path / "flags.jsonl"
    flags.write(log, [flags.flag("not_implemented", "tracer")], thread="t", question="q1")
    flags_report.main(["--log", str(log), "--days", "1"])
    assert "not_implemented/tracer" in capsys.readouterr().out
    monkeypatch.setenv("AGENT_FLAGS_LOG", "off")
    with pytest.raises(SystemExit, match="no flags are kept"):
        flags_report.main([])


def test_saying_studio_cannot_filter_has_its_own_code():
    said = "statement 1: Studio can filter, select, colour and open; never say it cannot."
    assert flags.blocked_code(said) == "says_studio_cannot"
