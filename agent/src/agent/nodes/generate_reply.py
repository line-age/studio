"""Answering a typed question, one step after another: what code answers by itself, what is
read first, the model's loop, the check of its draft (sent back once), and the reply."""

from langchain_core.messages import HumanMessage
from langchain_core.runnables import RunnableConfig

from src.agent.deps import Deps
from src.agent.generate.ask_model import ask_model
from src.agent.generate.build import build_reply, told_the_screen, with_changes
from src.agent.generate.check import Checked, check_draft
from src.agent.generate.commands import answered_by_code
from src.agent.generate.drawn import asks_whole, will_draw
from src.agent.generate.prepare import prepare
from src.agent.generate.turn import Ran, Turn
from src.agent.question import typed
from src.agent.reply import finish
from src.agent.state import AgentState
from src.answer.length import repeats_a_drawing, too_long
from src.answer.render import failure, which_earlier
from src.answer.schemas import Answer, Draft
from src.clients.store_client import object_in
from src.config import MAX_ATTACHED
from src.json_types import Json
from src.prompts.retry import RETRY, SHORTEN, SHORTER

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
    long: Checked | None = None
    for n in range(DRAFTS):
        ran = ask_model(turn, again=n > 0)
        if not isinstance(ran, Ran):
            return build_reply(turn, long) if long else ran
        told = told_the_screen(turn, ran)
        if told is not None:
            return told
        checked = check_draft(turn, ran)
        if isinstance(checked, Checked):
            statements = checked.rendered.statements
            asked_again = bool(statements) and statements[0].kind == "asked_again"
            if asked_again:
                return _ask_again(turn, checked)
            shorten = _too_long(turn, checked) if n == 0 else None
            if shorten:
                long = checked
                turn.messages = [*ran.messages, HumanMessage(shorten)]
                continue
            return build_reply(turn, _same_card(long, checked) if long else checked)
        if long:
            return build_reply(turn, long)
        _send_back(turn, ran, checked)
    return turn.end(failure("check_failed"))


def _too_long(turn: Turn, checked: Checked) -> str | None:
    """What an answer that is too long is told: it says over what is drawn under it, or it
    is over its length with nothing drawn. It is sent back once, and shown as it was when
    the shorter one does not pass the check."""
    said = [s.text for s in checked.rendered.statements if s.kind == "answer"]
    drawn = will_draw(checked.draft, turn.question.words, turn.question.network, turn.artifacts)
    if drawn and any(repeats_a_drawing(text) for text in said):
        return SHORTEN
    found = [problem for text in said for problem in too_long(text)]
    return SHORTER.format(found="; ".join(found)) if found else None


def _same_card(long: Checked, short: Checked) -> Checked:
    if asks_whole(long.draft) and all(s.kind == "answer" for s in short.draft.statements):
        for statement in short.draft.statements:
            statement.card = True
    return short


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
