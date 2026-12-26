"""What the graph keeps in a thread."""

# pyright: reportMissingTypeStubs=false
# (langgraph ships py.typed, but its namespace is shared by several distributions, so
# strict mode reports langgraph.graph as having no stubs. Its own annotations still check.)

from langgraph.graph import MessagesState

from src.json_types import Json


class AgentState(MessagesState, total=False):
    # Only `messages` is there from the start; each other key is set by the node that
    # first needs it, so nodes read them with .get().
    # The checked answer to the question whose message id is `answers`, as Studio renders
    # it (schemas.Answer). None while a question is being worked on.
    answer: Json | None
    answers: str | None
    # How many messages the thread held when the last turn ended.
    # The tools the model called for the last question, in order. For step lines and evals.
    tools: list[str]
    # What the grounding check found in each draft that was sent back. For traces and evals.
    blocked: list[list[str]]
    # What the Agent does for the question, in plain words, as it goes: sent on
    # the custom stream while `generate_reply` works, and kept here once it is done. The
    # search's own steps are set as it goes; Studio reads them from the graph's values.
    steps: list[Json]
    # What cite found in this thread (plan D4), kept until "Clear chat": `runs` (each
    # search, in order), `findings` (by handle, F1...), `pending` (a search waiting for
    # towns), `networks` (of each section searched for). Never cleared by a new question.
    cite: Json
    # The search the current question started, while it runs. Cleared by each question.
    cite_job: Json | None
    # What code noticed in this turn and could not handle (src/agent/flags.py): set by
    # `report_cite_search` and gathered by `note_flags`, the last node. Never shown.
    # Cleared by each question.
    flags: list[Json]
