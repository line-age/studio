"""The model's own web search, limited to the sources on the list.

The search runs on the provider's side: the model asks, the provider searches, and both
the question and the results come back inside the model's message. Code never searches.
It reads what was searched and what came back, counts it against the run's limit, and
reports a search that failed as failed.
"""

from collections.abc import Callable, Sequence
from typing import Any

from langchain_core.messages import AIMessage, BaseMessage
from pydantic import TypeAdapter, ValidationError

from src.cite.schemas import WebResult, WebSearch
from src.cite.sources.base import Source
from src.clients.store_client import as_object, object_in, objects_in

# A message's content blocks as the provider sends them: text, or an object per block.
_BLOCKS: TypeAdapter[list[dict[str, Any] | str]] = TypeAdapter(list[dict[str, Any] | str])

TOOL = "web_search"


def tool(domains: list[str], max_uses: int) -> dict[str, Any]:
    """The provider's search tool: these domains only, at most `max_uses` searches in
    one model call. The plain version is used so every search and its results stand in
    the message, where code can read them."""
    return {
        "type": "web_search_20250305",
        "name": TOOL,
        "max_uses": max_uses,
        "allowed_domains": domains,
    }


def is_tool(t: Any) -> bool:
    found = as_object(t)
    return found is not None and found.get("name") == TOOL


def _blocks(message: AIMessage) -> list[dict[str, Any]]:
    """The message's content blocks that are objects; a plain-text message has none."""
    try:
        blocks = _BLOCKS.validate_python(message.content)
    except ValidationError:
        return []
    return [b for b in blocks if not isinstance(b, str)]


def searches(
    messages: Sequence[BaseMessage], source_for: Callable[[str], Source | None] | None = None
) -> list[WebSearch]:
    """Every web search in the conversation, oldest first, with what it returned."""
    asked: dict[str, str] = {}
    found: list[WebSearch] = []
    for message in messages:
        if not isinstance(message, AIMessage):
            continue
        for block in _blocks(message):
            if block.get("type") == "server_tool_use" and block.get("name") == TOOL:
                query = object_in(block, "input").get("query", "")
                asked[block.get("id", "")] = str(query)
            elif block.get("type") == "web_search_tool_result":
                use = block.get("tool_use_id", "")
                record = WebSearch(id=use, query=asked.get(use, ""))
                if isinstance(block.get("content"), dict):  # an error stands in for the list
                    error = object_in(block, "content").get("error_code")
                    record.error = str(error or "unavailable")
                else:
                    for r in objects_in(block, "content"):
                        url = r.get("url", "")
                        source = source_for(url) if source_for and url else None
                        record.results.append(
                            WebResult(
                                url=url,
                                title=r.get("title") or "",
                                source=source.domain if source else "",
                            )
                        )
                found.append(record)
    return found


def used(messages: Sequence[BaseMessage]) -> int:
    """Searches that count against the limit: a failed one counts too."""
    return len(searches(messages))
