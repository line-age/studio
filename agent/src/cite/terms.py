"""Section in, search terms out. Pure code, no model."""

from pydantic import TypeAdapter, ValidationError

from src.cite.schemas import ATTRIBUTES, ClaimIn, LineType, RuledOut, SearchTerms, Section, Vocab
from src.cite.verifier import Rejected, canonical_line_type, normalize, normalize_value

# load_section has put the vocabulary's own name in place of the words given.
_LINE_TYPE: TypeAdapter[LineType | None] = TypeAdapter(LineType | None)


class InvalidSection(Exception):
    """The section cannot be searched; the message says why."""


def load_section(raw: object, vocab: Vocab) -> Section:
    """Validate and normalize one section."""
    if isinstance(raw, Section):
        raw = {**raw.model_dump(), "facts": [f.model_dump() for f in raw.facts]}
    try:
        section = Section.model_validate(raw)
    except ValidationError as e:
        problems = "; ".join(
            f"{'.'.join(str(p) for p in err['loc']) or 'section'}: {err['msg']}"
            for err in e.errors()
        )
        raise InvalidSection(problems) from None
    states = [state_code(s, vocab) for s in section.states]
    places = list(dict.fromkeys(p.strip() for p in section.places if p.strip()))
    name = (section.name or "").strip() or None
    if not places and not name and not states:
        raise InvalidSection("a section needs place names, a line name or states")
    given = list(dict.fromkeys(p.strip() for p in section.places_given if p.strip()))
    if stray := [p for p in given if p not in places]:
        raise InvalidSection(f"places_given not in places: {', '.join(stray)}")
    if not section.attributes:
        raise InvalidSection("attributes: ask for at least one")
    ruled_out: list[RuledOut] = []
    for n, r in enumerate(section.ruled_out):
        try:
            value = normalize_value(
                ClaimIn(attribute=r.attribute, value=r.value), vocab, section.facts
            )
        except Rejected as e:
            raise InvalidSection(f"ruled_out.{n}: {e}") from None
        ruled_out.append(r.model_copy(update={"normalized": value}))
    line_type = None
    if section.line_type and section.line_type.strip():
        line_type = canonical_line_type(section.line_type, vocab) or "other"
    return section.model_copy(
        update={
            "states": list(dict.fromkeys(states)),
            "places": places,
            "places_given": given,
            # Kept in the canonical order, so prompts and unknowns read the same way.
            "attributes": [
                *(a for a in ATTRIBUTES if a in section.attributes),
                *dict.fromkeys(a for a in section.attributes if a not in ATTRIBUTES),
            ],
            "ruled_out": ruled_out,
            "name": name,
            "line_type": line_type,
            "observations": sorted(section.observations, key=lambda o: o.year),
        }
    )


def state_code(value: str, vocab: Vocab) -> str:
    v = normalize(value)
    for code, forms in vocab.states.items():
        if v == code.casefold() or v in (normalize(f) for f in forms):
            return code
    raise InvalidSection(f"unknown state '{value}'")


def search_terms(section: Section, vocab: Vocab) -> SearchTerms:
    window = None
    if section.search_window:
        window = (section.search_window.from_year, section.search_window.to_year)
    return SearchTerms(
        line_type=_LINE_TYPE.validate_python(section.line_type),
        map_year=section.observations[0].year,
        places={p: variants(p, vocab.place_rules) for p in section.places},
        states={code: vocab.states[code] for code in section.states},
        names=name_variants(section.name, vocab) if section.name else [],
        line_words=line_words(section.line_type, vocab),
        fact_words=fact_words(section, vocab),
        window=window,
        flags=[] if section.places else ["low_confidence_no_places"],
    )


def fact_words(section: Section, vocab: Vocab) -> dict[str, list[str]]:
    """The words a page writes beside each fact asked for; a fact with none is left out."""
    facts = {f.key: f for f in section.facts}
    words: dict[str, list[str]] = {}
    for key in section.attributes:
        fact = facts.get(key)
        words[key] = (
            [*fact.beside, *(f for forms in fact.units.values() for f in forms), *fact.choices]
            if fact
            else vocab.fact_words.get(key, [])
        )
    return {key: [w.replace("_", " ") for w in found] for key, found in words.items() if found}


def line_words(line_type: str | None, vocab: Vocab) -> list[str]:
    own = vocab.line_types[line_type]["words"] if line_type in vocab.line_types else []
    return list(dict.fromkeys([*vocab.line_words, *(w for w in own if "line" in w.split())]))


def variants(text: str, rules: dict[str, list[str]]) -> list[str]:
    """The text plus every rewrite of a rule form into its alternatives."""
    found = [text]
    words = text.split()
    for forms in rules.values():
        folded = {f.casefold() for f in forms}
        for i, word in enumerate(words):
            if word.casefold() in folded:
                for form in forms:
                    found.append(" ".join([*words[:i], form, *words[i + 1 :]]))
    return list(dict.fromkeys(found))


def name_variants(name: str, vocab: Vocab) -> list[str]:
    found = variants(name, {"company": vocab.name_rules["company"]})
    suffixes = {s.casefold() for s in vocab.name_rules["company"]}
    words = name.split()
    if words and words[-1].casefold() in suffixes:
        found.append(" ".join(words[:-1]))
    pipe_line = vocab.name_rules["pipe_line"]
    for v in list(found):
        for form in pipe_line:
            if form.casefold() in v.casefold():
                start = v.casefold().index(form.casefold())
                found += [v[:start] + alt + v[start + len(form) :] for alt in pipe_line]
    return list(dict.fromkeys(found))
