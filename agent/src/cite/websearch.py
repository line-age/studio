"""The model's own web search, limited to the sources on the list.

The search runs on the provider's side: the model asks, the provider searches, and both
the question and the results come back inside the model's message. Code never searches.
It reads what was searched and what came back, counts it against the run's limit, and
reports a search that failed as failed.
"""

from langchain_core.messages import AIMessage, AnyMessage

from src.cite.schemas import WebResult, WebSearch

TOOL = "web_search"


def tool(domains: list[str], max_uses: int) -> dict:
    """The provider's search tool: these domains only, at most `max_uses` searches in
    one model call. The plain version is used so every search and its results stand in
    the message, where code can read them."""
    return {
        "type": "web_search_20250305",
        "name": TOOL,
        "max_uses": max_uses,
        "allowed_domains": domains,
    }


def is_tool(t) -> bool:
    return isinstance(t, dict) and t.get("name") == TOOL


def searches(messages: list[AnyMessage], source_for=None) -> list[WebSearch]:
    """Every web search in the conversation, oldest first, with what it returned."""
    asked: dict[str, str] = {}
    found: list[WebSearch] = []
    for message in messages:
        if not isinstance(message, AIMessage) or not isinstance(message.content, list):
            continue
        for block in message.content:
            if not isinstance(block, dict):
                continue
            if block.get("type") == "server_tool_use" and block.get("name") == TOOL:
                query = (block.get("input") or {}).get("query", "")
                asked[block.get("id", "")] = str(query)
            elif block.get("type") == "web_search_tool_result":
                use = block.get("tool_use_id", "")
                content = block.get("content")
                record = WebSearch(id=use, query=asked.get(use, ""))
                if isinstance(content, dict):  # an error stands in place of the list
                    record.error = str(content.get("error_code") or "unavailable")
                else:
                    for r in content or []:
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


def used(messages: list[AnyMessage]) -> int:
    """Searches that count against the limit: a failed one counts too."""
    return len(searches(messages))
