"""Run one section end to end in process and write result.json + result.html.

    uv run --env-file .env python -m src.cite.scripts.run samples/p001.json [--offline] [--no-web]

--offline reads only the recorded documents; the models still need their API key and the
model's own web search still runs. --no-web reads only the pages corpus lists
(CITE_CORPUS_URL). Never traced, whatever the shell says. A paid run: ask before starting
one. Results go to .data/cite/runs/{run id}/.
"""

# pyright: reportUnknownMemberType=false, reportUnknownVariableType=false
# (The edge with LangGraph and LangSmith: their stream and tracing_context carry Unknown
# in their own signatures. What is read from them is checked by as_object.)

import argparse
import json
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any

from langsmith import tracing_context

from src.cite.graph import graph
from src.cite.models import cite_session
from src.cite.output import write_run
from src.cite.settings import RUNS
from src.clients.store_client import as_object
from src.json_types import Json


def main() -> None:
    parser = argparse.ArgumentParser(description=(__doc__ or "").splitlines()[0])
    parser.add_argument("input", help="JSON file: {'section': {...}} or the section itself")
    parser.add_argument("--offline", action="store_true", help="recorded documents only")
    parser.add_argument("--no-web", action="store_true", help="no web search: corpus's pages only")
    args = parser.parse_args()
    raw: Any = json.loads(Path(args.input).read_text())
    section = raw.get("section", raw)
    run_id = datetime.now().strftime("%Y%m%d-%H%M%S-") + uuid.uuid4().hex[:6]
    with (
        tracing_context(enabled=False),
        cite_session(offline=args.offline, web_search=not args.no_web) as ctx,
    ):
        result: Json | None = None
        for mode, chunk in graph.stream(
            {"section": section},
            context=ctx,
            stream_mode=["custom", "values"],
            config={"recursion_limit": 200, "run_name": "cite-agent"},
        ):
            data = as_object(chunk)
            if data is None:
                continue
            if mode == "custom":
                print("·", data.get("progress", data))
            elif (found := as_object(data.get("result"))) is not None:
                result = found
    if result is None:
        raise SystemExit("cite ended without a result")
    directory = write_run(result, RUNS / run_id)
    print(
        f"{result['status']}: {len(result['claims'])} claims, "
        f"{len(result['citations'])} citations, {len(result['unknowns'])} unknown"
    )
    for claim in result["claims"]:
        print(
            f"  {claim['attribute']} = {claim['value']} "
            f"({claim['kind']}, confidence {claim['confidence']:.2f})"
        )
    print(f"→ {directory / 'result.html'}")


if __name__ == "__main__":
    main()
