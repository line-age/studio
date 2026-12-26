"""Reading one feature from store."""

import json
from typing import Annotated, Any

from langchain.tools import ToolRuntime
from langchain_core.tools import tool
from pydantic import Field

from src.answer.render import feature_name
from src.clients.store_client import StoreError
from src.config import FULL_VIEWS, REPEAT
from src.json_types import Json
from src.tools.question import DataSet, QuestionContext
from src.tools.views import feature_view, not_found, unresolved_feature, with_merged


@tool(response_format="content_and_artifact")
def read_feature(
    feature_id: Annotated[
        str,
        Field(
            description='The id of the section or line, as a tool or the message gave it, e.g. "s01".'
        ),
    ],
    runtime: ToolRuntime[QuestionContext, Any],
) -> tuple[str, Json]:
    """Everything recorded for one section or line: each claim with its status, dates and
    sources, and each link. Claims of a trace merged into a section come under
    held_through_a_merged_trace and are the section's own. A section's line is the `to` end
    of its confirmed part_of link.
    Use when: you need the facts of a section or line that is not attached.
    Not for: what is attached, already read for you; where a section lies or what is near
    it (read_context, find_nearby); a line's sections (line_sections)."""
    question = runtime.context
    resolved = question.resolve_feature_id(feature_id)
    if resolved is None:
        return unresolved_feature(feature_id)
    feature_id = resolved
    if feature_id in question.features_read:
        note = f"You already read {feature_id} for this question. Use that result."
        return note, {REPEAT: True}
    store = question.store
    try:
        feature = store.feature(feature_id)
    except StoreError as error:
        if error.kind == "bad_request":
            return unresolved_feature(feature_id)
        if error.kind == "not_found":
            return not_found(feature_id)
        raise
    merged, missing = with_merged(store, feature)
    whole = len(question.features_read) < FULL_VIEWS
    question.features_read.add(feature_id)
    view = feature_view(feature, merged, question.handles, citations=whole)
    if missing:
        view["could_not_read"] = (
            f"{len(missing)} trace(s) merged into this section could not be read, so "
            "what store holds for it may be more than shown here."
        )
    kind = "pipelines" if feature.get("kind") == "line" else "sections"
    if feature.get("kind") in ("line", "section"):
        kept = DataSet(kind, [feature["id"]], feature_name(feature), {feature["id"]: feature})
        view["data"] = question.keep(kept)
    return json.dumps(view, ensure_ascii=False), {"features": [feature, *merged]}
