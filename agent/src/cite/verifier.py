"""Code checks every proposed citation must pass before a claim can exist.

1. the document exists (the caller fetched its text from the source);
2. the quote aligns to the document's text (fuzzy, threshold) and every word of it is
   in the document;
3. each claimed value is stated in the aligned text (not just in the model's quote);
4. places of the section and its name are looked for in the quote, its paragraph and
   its headline; what was found feeds the confidence;
5. the date sense of the passage is recorded.
"""

import re
from dataclasses import dataclass, field
from functools import lru_cache
from typing import Any

from rapidfuzz import fuzz, process

from src.cite.schemas import ClaimIn, DateSense, PlaceFoundIn, SearchTerms, Vocab
from src.cite.sources.base import Doc

_CHARS = str.maketrans(
    {
        "‐": "-",
        "‑": "-",
        "‒": "-",
        "–": "-",
        "­": "-",
        "‘": "'",
        "’": "'",
        "“": '"',
        "”": '"',
        "|": "l",
    }
)
_SPLIT = re.compile(r"[\s—]+")
_PUNCT = ",;:()[]\"'!?"


class Rejected(Exception):
    """A check failed; the message is short, specific and safe to show the model."""


def fold(token: str) -> str:
    """Normalize one token: casefold, drop hyphens, fold common OCR confusions."""
    return token.translate(_CHARS).casefold().replace("-", "").replace("rn", "m")


def bare(token: str) -> str:
    return re.sub(r"[\W_]", "", token)


def split_words(text: str) -> list[str]:
    return [w for w in _SPLIT.split(text) if w]


@dataclass
class Text:
    """Words joined into normalized units with a map back to the original words.

    A word ending in a hyphen is joined to the next ("in- crease" -> "increase",
    "10- in." -> "10in."), so line-break hyphenation never breaks a match.
    """

    words: list[str]
    units: list[str] = field(default_factory=list)  # folded, punctuation kept
    unit_words: list[list[int]] = field(default_factory=list)
    norm: str = ""
    char_unit: list[int] = field(default_factory=list)
    _bare: list[str] | None = None
    _index: dict[str, list[int]] | None = None

    def __post_init__(self):
        text = ""
        ids: list[int] = []
        for i, word in enumerate(self.words):
            text += word.translate(_CHARS)
            ids.append(i)
            if text.endswith("-") and len(text) > 1 and i + 1 < len(self.words):
                continue
            unit = fold(text)
            if unit:
                self.units.append(unit)
                self.unit_words.append(ids)
            text = ""
            ids = []
        parts: list[str] = []
        for u, unit in enumerate(self.units):
            if parts:
                parts.append(" ")
                self.char_unit.append(u - 1)
            parts.append(unit)
            self.char_unit.extend([u] * len(unit))
        self.norm = "".join(parts)

    @property
    def bare(self) -> list[str]:
        if self._bare is None:
            self._bare = [bare(u) for u in self.units]
        return self._bare

    @property
    def index(self) -> dict[str, list[int]]:
        if self._index is None:
            self._index = {}
            for i, b in enumerate(self.bare):
                self._index.setdefault(b, []).append(i)
        return self._index

    def find(self, phrase: str, fuzzy: bool = False) -> list[int]:
        """Unit positions where the phrase starts.

        Phrase tokens ending in "." (abbreviations like "Ill.") must keep the period;
        other tokens compare without punctuation. With fuzzy=True, single long words
        also match OCR-damaged forms (ratio >= 85).
        """
        tokens = _phrase_units(phrase)
        if not tokens:
            return []
        first = bare(tokens[0])
        starts = list(self.index.get(first, []))
        if fuzzy and len(tokens) == 1 and len(first) >= 6:
            for word, _, _ in process.extract(
                first, self.index.keys(), scorer=fuzz.ratio, score_cutoff=85, limit=20
            ):
                if word != first:
                    starts.extend(self.index[word])
        found: list[int] = []
        for s in sorted(starts):
            if s + len(tokens) > len(self.units):
                continue
            if all(
                _token_match(t, self.units[s + k], fuzzy and len(tokens) == 1)
                for k, t in enumerate(tokens)
            ):
                found.append(s)
        return found

    def unit_span(self, start: int, end: int) -> tuple[int, int]:
        """Units covered by the character span [start, end)."""
        return self.char_unit[start], self.char_unit[max(start, end - 1)]


@lru_cache(maxsize=4096)
def _phrase_units(phrase: str) -> tuple[str, ...]:
    return tuple(Text(split_words(phrase)).units)


def _token_match(token: str, unit: str, fuzzy: bool) -> bool:
    if token.endswith("."):
        return unit.strip(_PUNCT) == token
    if fuzzy:
        return True  # fuzzy candidates were already filtered by ratio
    return bare(unit) == bare(token)


def normalize(text: str) -> str:
    return Text(split_words(text)).norm


@dataclass
class Match:
    score: float
    word_ids: list[int]
    page_text: str
    span: Text  # the aligned words, normalized


@dataclass
class ClaimCheck:
    claim: ClaimIn
    normalized: dict[str, Any]
    flags: list[str]


@dataclass
class Verification:
    match: Match
    accepted: list[ClaimCheck]
    rejected: list[tuple[ClaimIn, str]]
    date_sense: DateSense
    places_matched: list[str]
    place_found_in: PlaceFoundIn | None
    name_found: bool  # the section's name is in the quote, its paragraph or headline
    context: str  # headline + paragraph(s) around the quote, for the judge


def match_quote(page: Doc, quote: str, threshold: float, min_chars: int) -> Match:
    if "..." in quote or "…" in quote:
        raise Rejected("quote must be one contiguous passage, without ellipses")
    q = Text(split_words(quote))
    if len(q.norm) < min_chars:
        raise Rejected(f"quote too short (minimum {min_chars} characters)")
    text = _text_of(page)
    where = _page_ref(page)
    if not text.norm:
        raise Rejected(f"{where} has no text")
    al = fuzz.partial_ratio_alignment(q.norm, text.norm)
    if al is None or al.score < threshold:
        best = 0 if al is None else round(al.score)
        raise Rejected(f"quote not on {where} (best match {best}%)")
    first, last = text.unit_span(al.dest_start, al.dest_end)
    _check_words(q, text, first, last, where)
    word_ids = [w for u in range(first, last + 1) for w in text.unit_words[u]]
    span = Text([page.words[i].text for i in word_ids])
    return Match(
        score=round(al.score, 1),
        word_ids=word_ids,
        page_text=" ".join(page.words[i].text for i in word_ids),
        span=span,
    )


_TEXTS: dict[tuple[str, int], Text] = {}


def _text_of(page: Doc) -> Text:
    """A document's words, normalized once: a journal issue is 100,000 words and is
    quoted from several times in one run."""
    key = (page.url, len(page.words))
    if key not in _TEXTS:
        if len(_TEXTS) >= 8:
            _TEXTS.pop(next(iter(_TEXTS)))
        _TEXTS[key] = Text([w.text for w in page.words])
    return _TEXTS[key]


def _check_words(quote: Text, text: Text, first: int, last: int, where: str) -> None:
    """Fuzzy alignment tolerates OCR noise; a changed, added or dropped word must still fail.

    Walks the quote's words in order over the page words around the aligned span. Words
    of 4+ letters may differ by OCR noise; short words and anything with a digit must
    match exactly ("not", "gas", "10in"). A page word skipped between two quote words
    means the quote left it out ("is laying" for "is not laying").
    """
    start = max(0, first - 3)
    window = text.bare[start : last + 4]
    pos = None
    for word in quote.bare:
        if not word:
            continue
        if pos is None:
            hits = [k for k, w in enumerate(window) if _same_word(word, w)]
            if not hits:
                raise Rejected(f"'{word}' is not on {where}")
            pos = min(hits, key=lambda k: abs(k - (first - start)))
            continue
        ahead = window[pos + 1 : pos + 4]
        hit = next((k for k, w in enumerate(ahead) if _same_word(word, w)), None)
        if hit is None:
            raise Rejected(f"'{word}' is not on {where}")
        left_out = [w for w in ahead[:hit] if w.isalpha()]
        if left_out:
            raise Rejected(f"quote leaves out {', '.join(repr(w) for w in left_out)} from {where}")
        pos += hit + 1


def _same_word(word: str, page_word: str) -> bool:
    if word == page_word:
        return True
    if len(word) < 4 or any(c.isdigit() for c in word):
        return False
    return fuzz.ratio(word, page_word) >= 75


def _page_ref(page: Doc) -> str:
    return page.label


def diameters(span: Text, vocab: Vocab) -> set[float]:
    found: set[float] = set()
    pattern = r"(?<![\d.])(\d{1,2})(?:\s(\d)/(\d)|([¼½¾]))?\s?(?:inch(?:es)?\b|in\.|\")"
    for m in re.finditer(pattern, span.norm):
        found.add(_inches(m))
    words = "|".join(sorted(vocab.number_words, key=len, reverse=True))
    for m in re.finditer(rf"\b({words})\s?inch", span.norm):
        found.add(float(vocab.number_words[m.group(1)]))
    return found


def _inches(m: re.Match[str]) -> float:
    value = float(m.group(1))
    if m.group(2):
        value += int(m.group(2)) / int(m.group(3))
    if m.group(4):
        value += {"¼": 0.25, "½": 0.5, "¾": 0.75}[m.group(4)]
    return value


def parse_size(value: str, vocab: Vocab) -> float:
    v = normalize(value)
    m = re.search(r"(\d{1,2})(?:\s(\d)/(\d)|([¼½¾]))?", v)
    if m:
        return _inches(m)
    for word, n in vocab.number_words.items():
        if v.startswith(word):
            return float(n)
    raise Rejected(f"cannot read a diameter from '{value}' (use e.g. '10-in.')")


def years(span: Text) -> set[int]:
    return {int(y) for y in re.findall(r"\b(1[89]\d\d)\b", span.norm)}


_OWNER_NOISE = {
    "the", "co", "company", "corp", "corporation", "inc", "incorporated",
    "ltd", "and", "of", "&",
}  # fmt: skip


def owner_tokens(name: str) -> list[str]:
    return [b for b in Text(split_words(name)).bare if b and b not in _OWNER_NOISE]


def normalize_value(claim: ClaimIn, vocab: Vocab) -> dict[str, Any]:
    """The value as compared across passages, without looking at any page.

    Raises Rejected when the value cannot be read at all. `check_value` adds what the
    page must state; ruled-out values are compared on this form.
    """
    if claim.attribute == "Size":
        return {"inches": parse_size(claim.value, vocab)}
    if claim.attribute == "YearConstructed":
        m = re.search(r"\b(1[89]\d\d)\b", claim.value)
        if not m:
            raise Rejected(f"cannot read a year from '{claim.value}'")
        return {"year": int(m.group(1))}
    if claim.attribute == "Ownership":
        tokens = owner_tokens(claim.value)
        if not tokens:
            raise Rejected(f"'{claim.value}' is not a company name")
        return {"owner": " ".join(tokens)}
    if claim.attribute == "LineType":
        line_type = canonical_line_type(claim.value, vocab)
        if line_type is None:
            raise Rejected(f"unknown line type '{claim.value}'")
        return {"line_type": line_type}
    raise Rejected(f"unsupported attribute {claim.attribute}")


def same_value(a: dict[str, Any], b: dict[str, Any]) -> bool:
    """Equal normalized values; how a year was found ("basis") does not count."""
    return {k: v for k, v in a.items() if k != "basis"} == {
        k: v for k, v in b.items() if k != "basis"
    }


def check_value(
    claim: ClaimIn,
    span: Text,
    issue_year: int | None,
    sense: DateSense,
    map_year: int,
    vocab: Vocab,
) -> dict[str, Any]:
    """Return the normalized value, or raise Rejected if the page text doesn't state it."""
    value = normalize_value(claim, vocab)
    if claim.attribute == "Size":
        if value["inches"] not in diameters(span, vocab):
            raise Rejected(f"diameter {claim.value} is not stated in the quote")
        return value
    if claim.attribute == "YearConstructed":
        year = value["year"]
        if year > map_year:
            raise Rejected(f"year {year} is after the map year ({map_year})")
        stated = years(span)
        if year in stated:
            return {"year": year, "basis": "quote"}
        if year != issue_year:
            raise Rejected(
                f"year {year} is neither in the quote nor the issue year "
                f"({issue_year or 'not known'})"
            )
        if stated:
            dates = ", ".join(str(y) for y in sorted(stated))
            raise Rejected(f"the quote dates it {dates}, not the issue year")
        if sense == "by":
            raise Rejected(
                "the quote does not say the line was built, laid or completed around the issue date"
            )
        return {"year": year, "basis": "issue_date"}
    if claim.attribute == "Ownership":
        span_words = set(span.bare)
        for token in value["owner"].split():
            best = process.extractOne(token, span_words, scorer=fuzz.ratio) if span_words else None
            if best is None or best[1] < 85:
                raise Rejected(f"owner '{claim.value}' is not named in the quote")
        return value
    line_type = value["line_type"]
    if not any(span.find(w) for w in vocab.line_types[line_type]["words"]):
        raise Rejected(f"the quote does not say the line carries {line_type}")
    return value


def canonical_line_type(value: str, vocab: Vocab) -> str | None:
    v = normalize(value)
    for line_type, words in vocab.line_types.items():
        if v == normalize(line_type) or v in (normalize(a) for a in words["aliases"]):
            return line_type
    return None


def date_sense(span: Text, vocab: Vocab) -> DateSense:
    """Completed and in-operation outrank laying ("has completed laying"), unless they
    are still to come ("to be completed", "will be placed in operation")."""
    for sense in ("completed", "in_operation", "laying"):
        for phrase in vocab.date_sense[sense]:
            for at in span.find(phrase):
                future = sense != "laying" and "be" in span.bare[max(0, at - 2) : at]
                if not future:
                    return sense
    return "by"


def place_forms(terms: SearchTerms) -> dict[str, list[str]]:
    forms = dict(terms.places)
    forms.update(terms.states)
    return forms


def find_places(text: Text, terms: SearchTerms) -> list[str]:
    return [
        name
        for name, forms in place_forms(terms).items()
        if any(text.find(f, fuzzy=True) for f in forms)
    ]


def find_name(text: Text, terms: SearchTerms) -> bool:
    """The section's line or company name, in any of its forms, with every word of it
    there (OCR-tolerant). Company and line names vary in print, so this is a tie to the
    section, never a proof."""
    words = set(text.bare)
    for name in terms.names:
        tokens = owner_tokens(name)
        if tokens and all(
            (best := process.extractOne(t, words, scorer=fuzz.ratio)) and best[1] >= 85
            for t in tokens
        ):
            return True
    return False


def _paragraph_words(page: Doc, paragraphs: set[int]) -> list[int]:
    return [i for i, w in enumerate(page.words) if w.paragraph in paragraphs]


def _headline(page: Doc, first_paragraph: int) -> list[int]:
    """Up to two short paragraphs right before the quote's paragraph."""
    ids: list[int] = []
    for p in (first_paragraph - 1, first_paragraph - 2):
        words = _paragraph_words(page, {p})
        if not words or len(words) > 12:
            break
        ids = words + ids
    return ids


def check(
    page: Doc,
    quote: str,
    claims: list[ClaimIn],
    terms: SearchTerms,
    vocab: Vocab,
    threshold: float = 90.0,
    min_chars: int = 20,
) -> Verification:
    """Run every check. Raises Rejected if the quote itself fails; claims that fail
    their value check come back in `rejected`, the rest in `accepted`."""
    match = match_quote(page, quote, threshold, min_chars)
    sense = date_sense(match.span, vocab)
    paragraphs = {page.words[i].paragraph for i in match.word_ids}
    para_ids = _paragraph_words(page, paragraphs)
    head_ids = _headline(page, min(paragraphs))
    # A state alone confirms the location only for a section without place names.
    confirming = set(terms.places) or set(terms.states)
    where: PlaceFoundIn | None = None
    places = find_places(match.span, terms)
    looked_in: tuple[tuple[PlaceFoundIn, Text], ...] = (
        ("quote", match.span),
        ("paragraph", Text([page.words[i].text for i in para_ids])),
        ("headline", Text([page.words[i].text for i in head_ids])),
    )
    for name, text in looked_in:
        found = find_places(text, terms)
        if confirming & set(found):
            where, places = name, found
            break
    flags = [] if where else ["location_unconfirmed"]
    accepted: list[ClaimCheck] = []
    rejected: list[tuple[ClaimIn, str]] = []
    for claim in claims:
        try:
            normalized = check_value(claim, match.span, page.year, sense, terms.map_year, vocab)
        except Rejected as e:
            rejected.append((claim, str(e)))
            continue
        accepted.append(ClaimCheck(claim, normalized, list(flags)))
    context = " ".join(page.words[i].text for i in head_ids + para_ids)
    name_found = find_name(Text([page.words[i].text for i in head_ids + para_ids]), terms)
    return Verification(
        match=match,
        accepted=accepted,
        rejected=rejected,
        date_sense=sense,
        places_matched=places,
        place_found_in=where,
        name_found=name_found,
        context=context,
    )
