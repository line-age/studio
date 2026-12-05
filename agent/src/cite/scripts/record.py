"""Record web documents into tests/fixtures/web, where tests and offline runs read them.

    uv run python -m src.cite.scripts.record https://archive.org/details/sim_oil-gas-journal_1939-12-14_38_31 ...

Fetches each address with the same code that runs live (text only) and keeps it as one
file. Add a document only when a test or eval case needs it; never edit the files by
hand. Calls no model and costs nothing.
"""

import argparse

from src.cite.settings import FIXTURE_WEB, USER_AGENT, load_sources
from src.cite.sources.web import WebSource


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("urls", nargs="+")
    args = parser.parse_args()
    source = WebSource(load_sources(), FIXTURE_WEB, user_agent=USER_AGENT)
    for url in args.urls:
        doc = source.get(url)
        print(
            f"{doc.label}: {len(doc.words):,} words, {len(doc.paragraphs()):,} paragraphs"
        )


if __name__ == "__main__":
    main()
