"""How sure a finding is, from 0 to 1. Code works it out from checks; no model is asked.

Each check that passes adds its weight (config/confidence.toml). At or above the cut-off
a claim is a finding and can be proposed; below it, it is a lead. A claim the reviewer
found unclear, or one whose passage is about another line (`where.py`), is a lead
whatever it scores.

The number counts checks. Until the weights and the cut-off are tuned on sections whose
answers are known, it is not a measured chance of being right.
"""

from src.cite import where as where_
from src.cite.schemas import Check, CheckName, Claim, Confidence, PlaceFact, SearchTerms
from src.cite.sources.base import Doc
from src.cite.verifier import Verification, same_value

# Without a search window, a document dated up to this many years before the map fits.
YEARS_BEFORE_MAP = 5


def years_that_fit(terms: SearchTerms) -> tuple[int, int]:
    """The years asked for; without any, those just before the map, up to it."""
    return terms.window or (terms.map_year - YEARS_BEFORE_MAP, terms.map_year)


def passage_checks(
    checked: Verification,
    doc: Doc,
    terms: SearchTerms,
    weights: dict[str, float],
    facts: list[PlaceFact] | None = None,
) -> list[Check]:
    """The checks one passage can answer by itself. The quote is on the page, or this
    is never reached: the verifier rejects any other quote."""
    low, high = years_that_fit(terms)
    if doc.year is None:
        date_note = "the document's date is not known"
    elif terms.window:
        date_note = f"dated {doc.year}; years asked for {low} to {high}"
    else:
        date_note = f"dated {doc.year}; the map is from {high}, so {low} to {high} fit"
    if not terms.names:
        name_note = "no name is known for the section"
    else:
        name_note = f"looked for {terms.names[0]}"
    where = checked.place_found_in
    places = list(terms.places) or list(terms.states)
    # One search town far off the line does not tie the passage to it on its own.
    lone = where_.town_ties(checked.places_matched, facts or []) if where else None
    return [
        _check("quote_on_page", True, weights, "found word for word in the text read"),
        _check("company_near", checked.name_found, weights, name_note),
        _check(
            "town_near",
            where is not None and lone is None,
            weights,
            lone
            or (
                f"{', '.join(checked.places_matched)} in the {where}"
                if where
                else f"none of {', '.join(places) or 'the places'} in the passage"
            ),
        ),
        _check(
            "date_fits",
            doc.year is not None and low <= doc.year <= high,
            weights,
            date_note,
        ),
    ]


def _check(name: CheckName, passed: bool, weights: dict[str, float], note: str) -> Check:
    return Check(name=name, passed=passed, adds=weights[name] if passed else 0.0, note=note)


def settle(claims: list[Claim], documents: dict[str, str], config: Confidence) -> list[Claim]:
    """Every claim with its final checks, confidence and kind, once the run has ended.

    `documents` maps a citation id to the document it quotes. A second source is another
    document that says the same; two documents that say different things are both kept
    and both marked.
    """
    settled: list[Claim] = []
    for claim in claims:
        mine = {documents.get(i) for i in claim.citation_ids}
        others = [
            c
            for c in claims
            if c.attribute == claim.attribute
            and not ({documents.get(i) for i in c.citation_ids} & mine)
        ]
        agree = [c for c in others if same_value(c.normalized, claim.normalized)]
        differ = [
            c
            for c in others
            if not same_value(c.normalized, claim.normalized)
            # Two years are stages of one build unless they date the same stage.
            and (c.attribute != "YearConstructed" or c.date_sense == claim.date_sense)
        ]
        checks = [c for c in claim.checks if c.name != "second_source"]
        checks.append(
            _check(
                "second_source",
                bool(agree),
                config.weights,
                "another document says the same" if agree else "no other document says the same",
            )
        )
        reasons = dict(claim.flag_reasons)
        if differ:
            values = ", ".join(sorted({c.value for c in differ}))
            reasons["sources_disagree"] = f"another document says {values}"
        score = round(min(1.0, sum(c.adds for c in checks)), 2)
        # The reviewer unsure, or the passage about another line: a lead whatever it scores.
        unclear = "judge_unclear" in reasons or "other_line" in reasons
        settled.append(
            claim.model_copy(
                update={
                    "checks": checks,
                    "confidence": score,
                    "kind": "finding" if score >= config.cutoff and not unclear else "lead",
                    "flags": list(reasons),
                    "flag_reasons": reasons,
                }
            )
        )
    return settled
