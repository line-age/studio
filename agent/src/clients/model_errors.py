"""What a model's error means for the person waiting: one kind each, so a failure line
says what failed. Used by the answer and by the search engine alike."""

from typing import Literal

Kind = Literal["no_access", "timed_out", "busy", "other"]


def kind_of(error: BaseException) -> Kind:
    """`no_access`: the key was refused, the account has no credit or hit its spend
    limit; trying again will not help. `timed_out`: the model did not answer in time.
    `busy`: rate-limited or overloaded. `other`: anything else."""
    seen: set[int] = set()
    current: BaseException | None = error
    while current is not None and id(current) not in seen:
        seen.add(id(current))
        found = _kind(current)
        if found != "other":
            return found
        current = current.__cause__
    return "other"


def _kind(error: BaseException) -> Kind:
    import anthropic  # here, not at the top: only a failure pays for the import

    if isinstance(
        error,
        anthropic.AuthenticationError
        | anthropic.PermissionDeniedError
        | anthropic.EnforcedSpendLimitReachedError
        | anthropic.OrganizationOnHoldError
        | anthropic.CredentialsError,
    ):
        return "no_access"
    if isinstance(error, anthropic.APIStatusError):
        if error.status_code == 402:
            return "no_access"
        if error.status_code == 400 and "credit balance" in str(error).lower():
            return "no_access"
        if error.status_code in (408, 504):
            return "timed_out"
        if error.status_code in (429, 529):
            return "busy"
        return "other"
    if isinstance(error, anthropic.APITimeoutError):
        return "timed_out"
    return "other"


def worth_retrying(error: BaseException) -> bool:
    """Not when trying again cannot help: no access is no access the second time."""
    return kind_of(error) != "no_access"
