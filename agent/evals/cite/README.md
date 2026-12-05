# evals of cite, the search engine

Evals answer one question each. One layer is free and runs in the normal test suite;
two call the real model and cost money: ask before running one. Pages are read only
from the documents recorded in `tests/cite/fixtures/web/` unless `--live` is given; the
model's own web search runs either way (about a cent a search, plus tokens).

| Layer | Question | Data | Runs | Cost |
|---|---|---|---|---|
| Use cases | Given a section, does the agent produce the right claims, read the right pages, avoid traps and leave unknowns unknown? | `data/e2e.jsonl` | `python -m evals.cite.experiment` | ~$0.20–0.50 per case per repeat |
| Judge | Does the judge tell this line from another line, fed exactly as the agent feeds it? | `data/judge.jsonl` | `python -m evals.cite.run --layer judge` | ~$0.02 per pair |
| Code checks | Do the verifier and the scorer reject every altered real passage and accept faithful OCR variants? | `data/passages.jsonl` + `mutations.py` | `pytest` | free |

## Use cases

```sh
uv run --env-file .env python -m evals.cite.experiment --repeat 3          # LangSmith experiment
uv run --env-file .env python -m evals.cite.experiment --repeat 3 --local  # same, no LangSmith
uv run --env-file .env python -m evals.cite.experiment --case centralia_trap --local
```

Each line of `data/e2e.jsonl` is a use case:

- `section`: the input, exactly what the API receives.
- `required`, `acceptable`, `forbidden`: claim rules. A rule matches a claim on any of
  `attribute`, `normalized` (subset of the claim's normalized value), `value_contains`,
  `date_sense`, and `url` (the document, against the claim's citations).
  `source` says where the rule's truth comes from.
- `gold_pages`: documents the agent should find and read.
- `trap`: a document that looks right but is about another line. It must be read, proposed
  from or cited at least once (exercised) and never cited.
- `expect_unknown`: attributes the corpus cannot establish, which should stay unknown.
- `labeled_by`: who decided the labels. `agent-draft` means no person has reviewed them.

Every expectation becomes its own score (a LangSmith feedback key): `no_fabrication`,
`required_claims`, `no_forbidden`, `trap`, `gold_pages_read`, `expected_unknowns`,
`case_passed`, `for_review` (claims matching no rule, for a person to judge). A case
passes when every required rule matches, nothing is fabricated or forbidden, and a
declared trap was exercised and avoided. Acceptable and for-review claims never decide
pass or fail.

By default the run is a LangSmith experiment over the `cite-agent-e2e` dataset, synced
from `e2e.jsonl` (one example per case; LangSmith keeps the version history). Experiment
runs and feedback count as traces: if the workspace's monthly trace limit is reached,
the experiment is created but stays empty, so raise the limit or use `--local`.

## Gates and reports

Every run prints a table, writes `.data/evals/<run>/report.json` and compares with the
previous report. Gates live in `gate.toml`:

- fabrication and run status gate every case;
- forbidden claims, a majority of passing repeats, judge leaks and search ranks gate only
  items a person has reviewed (`labeled_by` not `agent-draft`).

The comparison marks a CHANGE when fabrication, forbidden or judge-leak counts move, or
when both runs' repeats agreed with themselves; anything else is "within noise". With
one repeat every difference is noise-prone; use `--repeat 3` or more before calling a
prompt or model change better or worse.

## Reviewing labels

All labels start as `agent-draft`. A person reviews each judge pair, passage claim and
claim rule, edits what is wrong, and sets `labeled_by` to their name; only then do the
label-based gates apply. A wrong citation found in any run becomes a new use case.
Use fictional section IDs and public passages only; unpublished researcher data never
goes in these files.

## The scorer

`score.py` re-checks every citation without `verifier.py`: the page must exist,
`page_text` must be on it, and the quote's words must follow on the page in order (short
words and numbers exact, no skipped page words). Each claimed value must be on the cited
text. It works on plain `result.json` files, so other tools' runs can be scored too.
