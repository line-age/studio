"""The check of a draft: every fact in it must have been read for this question."""

from dataclasses import dataclass

from src.agent.generate.turn import Ran, Turn
from src.answer.grounding import problems_of, reads_from
from src.answer.render import Read, Unfillable, render
from src.answer.schemas import Answer, Draft, DraftRef, Question
from src.clients.network_words import line_word
from src.clients.store_client import object_in


@dataclass
class Checked:
    draft: Draft
    rendered: Answer
    read: Read


def check_draft(turn: Turn, ran: Ran) -> Checked | list[str]:
    """The draft as it is shown, with what it rests on; or what is wrong with it."""
    turn.steps.start("Checking the answer")
    if not isinstance(ran.draft, Draft):
        return ["no answer in the required shape"]
    draft, read = ran.draft, _read_for(turn)
    for statement in draft.statements:
        for ref in statement.refs:
            if ref.type == "claim":
                ref.id = turn.context.handles.resolve(ref.id)
    _point_unknowns_at_the_attached_thing(draft, turn.question, read)
    try:
        rendered = render(draft, read)
        problems = problems_of(draft, rendered, read)
    except Unfillable as error:
        return [str(error)]
    except Exception as error:  # noqa: BLE001 - a bug here must not show an answer
        return [f"the answer could not be checked: {type(error).__name__}"]
    return problems or Checked(draft, rendered, read)


def _read_for(turn: Turn) -> Read:
    read = reads_from(turn.artifacts)
    read.findings = object_in(turn.searches, "findings")
    read.asked_about = turn.attached
    read.words = turn.question.words
    read.line = line_word(turn.question.network)
    read.earlier = [q.words for q in turn.earlier]
    return read


def _point_unknowns_at_the_attached_thing(draft: Draft, question: Question, read: Read) -> None:
    """An unknown is about the one thing attached. When the model left out which, code
    names it: the attached section or pipeline, if it was read. The check still decides
    whether store really holds nothing there."""
    attached = [i.id for i in question.about if i.kind in ("section", "pipeline") and i.id]
    if len(attached) != 1 or attached[0] not in read.features:
        return
    for statement in draft.statements:
        if statement.kind == "unknown" and not any(r.type == "feature" for r in statement.refs):
            taken = {r.key for r in statement.refs}
            key = next(k for k in ("attached", "attached_1", "attached_2") if k not in taken)
            statement.refs.append(DraftRef(key=key, type="feature", id=attached[0]))
