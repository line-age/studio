"""Expose the graph to the server (`langgraph dev`), and what it streams. Nothing else
belongs here."""

from langgraph.stream import CustomTransformer

from src.agent.graph import build_graph
from src.config import load, refuse_undecided_tracing

# Fails here, before any question is taken, if tracing is on without its switch.
refuse_undecided_tracing()

graph = build_graph(flags_log=load().flags_log)


def stream_transformers() -> list[type[CustomTransformer]]:
    """Read by the server, by this name: without it the stream Studio follows leaves out
    what `generate_reply` sends of its steps, and the working line stands still."""
    return [CustomTransformer]
