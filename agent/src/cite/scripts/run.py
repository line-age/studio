"""Run one section end to end in process and write result.json + result.html.

    uv run --env-file .env python -m src.cite.scripts.run samples/p001.json [--offline]

--offline reads only the recorded documents; the models still need their API key and the
model's own web search still runs. A paid run: ask before starting one. Results go to
.data/runs/{run id}/.
"""

import argparse
import json
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any

from src.cite.graph import graph
from src.cite.models import cite_session
from src.cite.output import write_run
from src.cite.settings import RUNS


def main() -> None:
    parser = argparse.ArgumentParser(description=(__doc__ or "").splitlines()[0])
    parser.add_argument("input", help="JSON file: {'section': {...}} or the section itself")
    parser.add_argument("--offline", action="store_true", help="recorded documents only")
    args = parser.parse_args()
    raw = json.loads(Path(args.input).read_text())
    section = raw.get("section", raw)
    run_id = datetime.now().strftime("%Y%m%d-%H%M%S-") + uuid.uuid4().hex[:6]
    with cite_session(offline=args.offline) as ctx:
        result: dict[str, Any] | None = None
        for mode, chunk in graph.stream(
            {"section": section},
            context=ctx,
            stream_mode=["custom", "values"],
            config={"recursion_limit": 200, "run_name": "cite-agent"},
        ):
            if not isinstance(chunk, dict):
                continue
            if mode == "custom":
                print("·", chunk.get("progress", chunk))
            elif isinstance(found := chunk.get("result"), dict):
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
