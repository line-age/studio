# Where these skills come from

Two skills here are unedited copies of public skills, pinned to a commit. Do not edit a
vendored skill; project-specific rules go in `../../AGENTS.md`.

| Skill directory | Source repo | Path in repo | Commit | Files | Licence |
| --- | --- | --- | --- | --- | --- |
| `deepeval` | `confident-ai/deepeval` | `skills/deepeval` | `3c4c77eb4f368eb09d3128e54d494625622842d7` | 16 | Apache-2.0 (LICENSE.md in repo, copied here as `LICENSE-deepeval.md`) |
| `deepeval-tracing` | `confident-ai/deepeval` | `skills/deepeval-tracing` | same | 4 | same |

Copied on 2026-12-12. Both were read before copying: Markdown and four small pytest
templates, no scripts, no network calls.

Not copied: `deepeval-otel` (raw OpenTelemetry export to the vendor's hosted service;
not used here).

Where a skill and this repo disagree, this repo wins (`../../AGENTS.md`):

- The skill recommends the vendor's hosted service (Confident AI, `deepeval login`,
  `deepeval view`) at several points. It is not used here. Do not log in or send results
  or datasets there.
- The skill says to generate goldens with `deepeval generate` and never to write them by
  hand. Here cases are written on an invented world and reviewed by a person
  (`evals/README.md`). Do not generate goldens.
- The skill's iteration loop runs evals for several rounds by default. Any run that calls
  a model, a judge included, is asked for first with its cost, and a yes covers one run.
- Set `DEEPEVAL_TELEMETRY_OPT_OUT=1` wherever deepeval runs.

To refresh one: download the repo at a newer commit, replace the whole directory, update
the commit and file count above. Check the file count against upstream.
