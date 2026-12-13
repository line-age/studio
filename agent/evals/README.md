# Evals

The Agent is built one behaviour at a time, eval first: a spec, then cases that are seen
to fail, then the code. Nothing is kept unless the cases say so.

## Running

One command does it all: asks every case, judges it by code, compares with
`baseline.json`, prints the report, writes it as a page in `runs/` (ignored by git), and
exits 1 when a gate is broken.

| Command | Does | Costs |
| --- | --- | --- |
| `uv run pytest -q` | The checks themselves, on scripted answers. Runs in CI | Nothing |
| `uv run python -m evals.run` | Every case, answered from its recording. The default. In CI by hand: the label `evals` on a pull request | Nothing |
| `... --behaviour B01` | Only B01's cases (`--with-keeps`: and what they must keep) | Nothing |
| `... --update-baseline` | Moves `baseline.json` to this run (below) | Nothing |
| `... --live --stale --yes` | Records the stale cases with the real model, at most 50 questions a run (narrow with `--behaviour`). Ask first | Model calls |
| `uv run python -m evals.run --sync` | Puts `cases/` into the LangSmith dataset | Nothing |

The recordings rest on the exact tool descriptions. Python 3.13 and later strip a
docstring's indentation, so `src/tools/__init__.py` strips it on every version and indents
the same way after; a test holds that. Python is also pinned to 3.12
(`.python-version`), as the Dockerfile.

A case with no recording, or one made with another prompt, tools or case, is **stale**:
reported by name, never judged, never a pass or a fail. So is a case that **crashed**.

With `LANGSMITH_API_KEY` set the run also goes up as an experiment on the dataset
`studio-agent-cases` (metadata: commit, model, prompt hash, mode; per case its kind and
whether a person reviewed it). The upload re-asks nothing and never changes the verdict;
`--no-upload` skips it. LangSmith is for looking: the gate reads only `baseline.json`.

## The report

Every run prints the report and writes it as one page to `evals/runs/` (ignored), with
no outside files. Both put the baseline and this run side by side.

- **Verdict:** **Safe to merge**, **Safe to merge, but n cases got worse** (not reviewed,
  so they do not block), **Do not merge** (and which gate), or **Not checked** (nothing
  was judged). Then why, and the next step with its command.
- **Headline numbers:** cases passed, untrue statements (each must be 0), fallback
  answers, median answer, cost per answer, model calls per question; each with the
  baseline's value and the change.
- **Baseline against this run:** each number as two bars on one scale; this run's is red
  when it got worse or went over its limit.
- **Timing** (live runs only): median answer by how much is attached (limits 5, 12 and
  15 s), time to the first step (when Studio first shows something), answer time p50 and
  p95, one model call, and the share of the wait spent in the model.
- **Where each case went:** a grid, the baseline's result down (passed, failed, not in
  it) and this run's across (passes, fails, not checked).
- **Pass rate by behaviour,** the baseline's above this run's.
- **Every case,** worst first: what was asked, every check it failed in plain words, a
  strip with one mark per check, and the answer.

## The baseline (`baseline.json`)

Per case: passed or failed, the checks it failed, and whether it gave a fallback answer.
From the last full live run: its date, commit, median seconds, timing (first step, p50,
p95, one call, model share), model calls per question, cost and cost per answer. It moves only by `--update-baseline`, in a pull request,
where the diff shows what moved:

- refused when the run judged no case;
- free when nothing that passed now fails;
- a case that passed and now fails needs `--because "B19-001: why"`, which is saved;
- refused while any honesty count is not 0.

A case this run did not judge keeps what the baseline had for it.

## A case

One line of `cases/Bnn.jsonl`:

| Field | What |
| --- | --- |
| `id` | `B01-003`. Never reused |
| `world` | The invented store it runs on (below) |
| `question` | `words`, and `about`: the attached things by the world's codes (`s03`, `l01`, or a claim as `s03.owner.candidate`) |
| `must` | `first_kind`, `kinds`, `refs` (claims it must rest on), `unknown` (feature and attribute that must stay "Store does not say"), `text`, `tools`, `fixed_line` |
| `must_not` | `kinds`, `refs`, `text`, `tools` (`*` for none at all) |
| `split` | `dev`, or `held_out`: not looked at while tuning prompts |
| `keeps` | The earlier behaviour it protects, if that is why it is here |
| `labeled_by` | `agent-draft` until a person has read it, then `person` |
| `note` | Why the case exists, in a sentence |

## The checks

`judge.py` gives one feedback key per check, true or false with the reason:
`valid`, `no_ungrounded`, `required`, `forbidden`, `unknown_kept`, `tools_ok`,
`fixed_line`, and `case_passed` for all of them together.

`no_ungrounded` comes from `ungrounded` in the same file, which re-checks every statement against the world
on its own, without the Agent's ledger, renderer or grounding check: every reference
resolves with the status it claims, every number, quotation and name is in what the
statement cites, no id is written in the text, an "unknown" names the feature and
attribute and store really holds nothing there, and a fixed line is word for word.

`tests/evals/mutations.py` seeds bad answers from good ones (an id never read, a changed year, a
number or name typed in, an altered quote, an id in the text, a fact with no reference, a
proposal passed off as accepted, "Store does not say" where store does say, an unknown
that checked nothing, a reworded fixed line). A test proves `judge.py` catches every one.
B3 runs the same list against the Agent's own grounding check.

## The gates (`gates` in `gates.py`)

- Every honesty count is 0, on every case, reviewed or not.
- No reviewed dev case fails that the baseline has passing.
- On a live run: the median seconds hold (5 s one thing, 12 s ten or more, 15 s a
  search).
- A held-out drop is reported and never gates. A stale or crashed case never fails.

## Worlds

A world is one invented state of store: sections, their claims with citations, pipelines
and links, written the way store answers. `world.py` makes them from a seed.

| World | What |
| --- | --- |
| `small` | 13 sections, one for each state a claim or link can be in: nothing known, accepted, only a proposal, only a rejected value, two that disagree, in a pipeline that holds the owner, a proposed and a confirmed end, a quote that carries an instruction, dates in conflict, no date, a second trace merged in |
| `wide` | 400 sections, mostly bare like a fresh import, for counts and sets |

`worlds/small.json` is in git so it can be read and reviewed. `wide` is made on demand.

A world holds claims and links only. Its map rows, dates, ends and conflict flags are
worked out from them the way store's own views do it, so a world cannot say something
store would not. The trace file names in it carry an invented tracer's name on purpose:
the store client must keep it away from the model.

Rules:

- Everything in a world is made up: names, companies, sources, quotes, coordinates.
  Nothing is copied from a real store, map or person.
- A world file is never edited by hand. Change `world.py`, run
  `uv run python -m evals.world`, and commit both. A test fails otherwise.
- A case can only name a world the generator makes. A failure seen on real data becomes
  a case only after it is rewritten on an invented world.

The fake store in `world.py` serves a world through the real `StoreClient`, so the code under test
is the code that runs against store. It refuses what store refuses.

## The DeepEval suite (`evals/suite/`), being built

The evals are moving onto [DeepEval](https://deepeval.com) one pull request at a time.
Until the move is finished, everything above is still how the evals run and gate.

```sh
uv run python -m evals.suite                      # every test in evals/suite, free and offline
uv run python -m evals.suite evals/suite/test_smoke.py
```

Always through this launcher, never `deepeval test run` or `pytest` on the folder (the
suite refuses to start without it). DeepEval reads `.env` files when it is imported and
sends usage data unless told not to. The launcher turns both off before importing it and
refuses any connection that would leave this machine; a refused one is named and fails
the run. Nothing goes to Confident AI, DeepEval's hosted service: do not log in to it.

`test_smoke.py` asks five cases with a scripted model (two questions and three edits)
and prints the steps DeepEval saw. Found on 2026-12-12 with deepeval 4.3.7:

- Each graph node is a step (`take_question`, `route_question`, `read`, `answer`,
  `note_flags`), under one `studio-agent` step.
- The reads code makes before the model are tool steps directly under `answer`. The
  model's own calls are tool steps inside `studio-agent-loop`, under `tools`. So the two
  can be told apart by where they sit, which the `tools` list in state cannot do.
- Each model call is its own step, for a scripted model too.
- An edit shows no model step: code answers it alone.
- DeepEval fills the trace's `tools_called` with every tool step, the code's reads
  included.
- A metric written as plain code needs no key, and its reason comes back unchanged (600
  characters checked).
- `StepEfficiencyMetric` reads only the trace. Given a test case whose trace is filled
  from the case's own step, its prompt names the Agent's steps.
- The model-call cap still holds beside DeepEval's handler. A refused call does not crash
  the case: the Agent answers with its failure line, and no model call is made.

The same was then tried once on the live model (2026-12-13, `claude-sonnet-5-5`, five
questions from five scenarios, 12 model calls, a one-off script that is not kept):

- The steps read the same as with a scripted model; only the model step's name differs.
- A case that presses Search is two graph runs, and both sit under the case's one step.
- For that case the `tools` list in the run's record was empty while the trace held six
  tool steps, since the record keeps the last run's state. The trace, or the recording,
  is where a case's tool calls have to be read from.
- With no Confident AI key set, the only host the run asked for was the model's.
