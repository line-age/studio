"""Every kind the model may draft has its own branch in render_statement.

render_statement used to fill any kind it did not name as if it were a fact. Now it
raises NotImplementedError instead, and this test drafts each kind once to show that no
kind reaches that line. A kind added to DraftStatement fails here until it is handled.
"""

from typing import get_args

import pytest

from src.answer.render import Read, render_statement
from src.answer.schemas import DraftStatement

DRAFT_KINDS = get_args(DraftStatement.model_fields["kind"].annotation)


def test_the_kinds_are_read_from_the_schema() -> None:
    assert "fact" in DRAFT_KINDS
    assert len(DRAFT_KINDS) > 10


@pytest.mark.parametrize("kind", DRAFT_KINDS)
def test_every_draft_kind_has_its_own_branch(kind: str) -> None:
    draft = DraftStatement.model_validate({"kind": kind, "text": "", "refs": []})
    try:
        render_statement(draft, Read())
    except NotImplementedError:
        pytest.fail(f"render_statement has no branch for {kind!r}")
    except Exception:  # noqa: BLE001, S110 - an empty read may not fill it; that is fine
        pass


def test_a_change_kind_nobody_handles_is_not_offered_as_an_add() -> None:
    # offer() used to treat any kind it had not named as Add or Move.
    from src.flows.change_flow import Request, offer

    request = Request(kind="add")
    request.kind = "planted"  # type: ignore[assignment] - a kind the Literal does not list
    section = {"id": "s1", "kind": "section", "network": "n1"}
    with pytest.raises(AssertionError):
        offer(request, [section], [], lambda _: [], lambda _: {})
