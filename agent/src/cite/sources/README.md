# sources

A document is one web address read as plain text (`base.py`): its words in reading
order, the paragraph each stands in, a title and a date when the source gives one. No
page images, no word positions.

- `web.py` fetches an address on the list in `config/sources.toml` and no other. Two
  routes: `internet_archive` reads an item's plain text file and catalogue record;
  `html` reads a page's visible text. A refusal, a page that needs a browser or a file
  that is not text is `NotReadable`, recorded as not read. Every document read is kept
  as one gzipped file in the cache; with `offline=True` only those files are read.
- `corpus.py` asks corpus, our own index of the journals, which pages mention the
  section, and merges what it answers by page. It reads no page itself.

The recorded documents for tests are in `tests/cite/fixtures/web/`: short passages of
public journal issues, cut to the paragraphs the tests read. Add one only when a test
needs it, with `uv run python -m src.cite.scripts.record <url>` (free; no model).
