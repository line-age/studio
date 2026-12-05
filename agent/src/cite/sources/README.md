# sources

Everything the agent knows about a source goes through the `SourceAdapter` contract in
`base.py`: `search(query) -> SearchResult` and `get_page(issue_id, leaf) -> Page`, with
`SourceUnavailable` (retryable) and `NotInCorpus` (the page or issue does not exist
here). Nodes and tools never call a source's HTTP API directly, so a Corpus API adapter
can replace Internet Archive without touching the agent, verifier or report.

## Internet Archive (`internet_archive.py`)

- **Issues** are found by identifier prefix per journal (`config/journals.toml`); the
  identifier encodes date, volume and number. Searches walk issues nearest the map year
  first, up to `max_issues_per_query`.
- **Search** runs locally over each issue's per-page OCR text (`_hocr_searchtext` split
  by `_hocr_pageindex`), using the same OCR-tolerant normalizer as the verifier.
- **Pages** come from `_djvu.xml` (words, boxes, paragraphs) with printed page labels
  from `_page_numbers.json`. Leaves are 0-based in every file.
- **Cache**: files are kept under `.data/ia/{issue_id}/` with IA's names (`_djvu.xml`
  gzipped). The cache is disposable.

Evidence for these choices is in `../docs/reference/source-evidence.md`.

## Offline mode and the fixture corpus

`InternetArchive(journals, "tests/fixtures/ia", offline=True)` reads only files already
in that directory and never opens a connection; anything else raises `NotInCorpus`,
which tools return to the model as "issue not available". The fixture corpus is closed:
full files for a fixed set of issues, added only with

```sh
uv run python -m scripts.record <issue_id>…
```

Add an issue only when a test or eval case needs it, and never edit fixture files by hand.
