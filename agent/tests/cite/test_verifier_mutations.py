"""Code-check layer (L0): every altered passage is rejected and every faithful variant
accepted, by the verifier and by the eval scorer's independent re-check."""

import pytest

from evals.cite.mutations import items, load_passages
from evals.cite.score import recheck, value_on_page
from src.cite import verifier
from src.cite.schemas import Citation, Claim, ClaimIn
from src.cite.terms import load_section, search_terms
from tests.cite.support import VOCAB

ITEMS = [item for p in load_passages() for item in items(p)]
NORMALIZED = {
    "Size": lambda v: {"inches": float(v.split("-")[0])},
    "Ownership": lambda v: {"owner": " ".join(verifier.owner_tokens(v))},
    "YearConstructed": lambda v: {"year": int(v), "basis": "issue_date"},
}


def check(source, item):
    page = source.get(item.passage["url"])
    section = load_section(item.passage["section"], VOCAB)
    terms = search_terms(section, VOCAB)
    claims = [ClaimIn(**c) for c in item.claims]
    return page, verifier.check(page, item.quote, claims, terms, VOCAB)


def citation(source, item) -> Citation:
    """The citation an agent would store if this quote had been accepted."""
    page = source.get(item.passage["url"])
    original = verifier.match_quote(page, item.passage["quote"], 90, 20)
    return Citation(
        id=item.id,
        source=page.source,
        source_name=page.source_name,
        document=page.url,
        title=page.title,
        date=page.date,
        quote=item.quote,
        page_text=original.page_text,
        passage="",
        url=page.url,
        places_matched=[],
        place_found_in=None,
    )


@pytest.mark.parametrize("item", ITEMS, ids=lambda i: i.id)
def test_verifier(source, item):
    if item.accept:
        _, v = check(source, item)
        assert [c.claim.value for c in v.accepted] == [c["value"] for c in item.claims]
    elif item.altered_claims:
        _, v = check(source, item)
        assert v.accepted == [] and len(v.rejected) == len(item.altered_claims)
    else:
        with pytest.raises(verifier.Rejected) as rejected:
            check(source, item)
        # Reasons name words in the verifier's OCR-folded form ("rn" reads as "m").
        assert item.marker.replace("rn", "m") in str(rejected.value).lower()


@pytest.mark.parametrize("item", ITEMS, ids=lambda i: i.id)
def test_scorer_recheck(source, item):
    cited = citation(source, item)
    if item.altered_claims:
        for c in item.altered_claims:
            claim = Claim(
                id=item.id,
                attribute=c["attribute"],
                value=c["value"],
                normalized=NORMALIZED[c["attribute"]](c["value"]),
                date_sense="by",
                citation_ids=[cited.id],
            )
            assert not value_on_page(claim, cited)
    else:
        assert (recheck(cited, source) is None) == item.accept
