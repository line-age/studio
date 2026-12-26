"""Answering a typed question, one step after another: what code answers by itself, what is
read first, the model's loop, the check of its draft (sent back once), and the reply."""

from langchain_core.messages import HumanMessage
from langchain_core.runnables import RunnableConfig

from src.agent.deps import Deps
from src.agent.generate.ask_model import ask_model
from src.agent.generate.build import build_reply, told_the_screen, with_changes
from src.agent.generate.check import Checked, check_draft
from src.agent.generate.commands import answered_by_code
from src.agent.generate.prepare import prepare
from src.agent.generate.turn import Ran, Turn
from src.agent.question import typed
from src.agent.reply import finish
from src.agent.state import AgentState
from src.answer.render import failure, which_earlier
from src.answer.schemas import Answer, Draft
from src.clients.store_client import object_in
from src.config import MAX_ATTACHED
from src.json_types import Json
from src.prompts.retry import RETRY

DRAFTS = 2


def generate_reply(deps: Deps, state: AgentState, config: RunnableConfig) -> Json:
    message, question = typed(state)
    said = answered_by_code(deps, question, message, object_in(state, "cite"))
    if said is not None:
        return said
    if len(question.about) > MAX_ATTACHED:
        # Nothing is read: a change asked in words has its own limit, checked above.
        blocked = [[f"{len(question.about)} things attached, over {MAX_ATTACHED}"]]
        return finish(failure("too_many_attached"), message, [], blocked)
    turn = prepare(deps, state, config, message, question)
    return _answer(turn) if isinstance(turn, Turn) else turn


def _answer(turn: Turn) -> Json:
    return with_changes(turn, _answered(turn))


def _answered(turn: Turn) -> Json:
    for n in range(DRAFTS):
        ran = ask_model(turn, again=n > 0)
        if not isinstance(ran, Ran):
            return ran
        told = told_the_screen(turn, ran)
        if told is not None:
            return told
        checked = check_draft(turn, ran)
        if isinstance(checked, Checked):
            statements = checked.rendered.statements
            asked_again = bool(statements) and statements[0].kind == "asked_again"
            return _ask_again(turn, checked) if asked_again else build_reply(turn, checked)
        _send_back(turn, ran, checked)
    return turn.end(failure("check_failed"))


def _send_back(turn: Turn, ran: Ran, problems: list[str]) -> None:
    draft = ran.draft
    written = draft.model_dump_json() if isinstance(draft, Draft) else repr(draft)
    turn.blocked.append([*problems, "draft: " + written[:1500]])
    turn.messages = [
        *ran.messages,
        HumanMessage(RETRY.format(problems="\n".join(f"- {p}" for p in problems))),
    ]


def _ask_again(turn: Turn, checked: Checked) -> Json:
    """An earlier question asked again (R16): its attached things read now and answered
    as that question was, under code's line saying so. The earlier question is put to
    `generate_reply` as if it were new; it is never kept in the thread."""
    [statement] = checked.draft.statements  # checked: it is the whole answer
    earlier = turn.earlier[which_earlier(statement.value, checked.read.earlier)]
    again = HumanMessage(
        earlier.words,
        id=f"{turn.message.id}-again",
        additional_kwargs={"question": earlier.model_dump(mode="json"), "again": True},
    )
    state: AgentState = {**turn.state, "messages": [*turn.state["messages"], again]}
    out = generate_reply(turn.deps, state, turn.config)
    said = Answer.model_validate(out["answer"])
    said.statements.insert(0, checked.rendered.statements[0])
    turn.steps.items += out["steps"]
    turn.tools += out["tools"]
    turn.blocked += out["blocked"]
    return {**out, **turn.end(said)}
