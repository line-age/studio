import re
from collections.abc import Iterator
from dataclasses import dataclass

from src.answer.marking import QUOTED, marked, things_named
from src.answer.render import BY_HAND, Read
from src.clients import value_rules
from src.clients.store_client import objects_in

_SENTENCE_ENDS = re.compile(r"[.;!?](?=\s|$)|\n")

_ABOUT = (
    r"(?:thing\d+|it|them|either(?: of them)?|both(?: of them)?|the two|"
    r"(?:this|the) (?:pipeline )?section(?: itself)?|(?:this|the) pipeline(?: as a whole)?)"
)
_OBJECT = rf"(?:(?: for| of) (?P<about>{_ABOUT})\b)?"
_WHO = {
    "owner": rf"who (?:owns|owned) {_ABOUT}\b",
    "operator": rf"who (?:operates|operated|runs|ran) {_ABOUT}\b",
    "name": rf"what {_ABOUT} (?:is|was) called",
}
_GIVES = (
    r"(?:gives?|names?|says?|states?|records?|tells?|shows?|cites?|lists?|mentions?|knows?|"
    r"identif(?:y|ies))"
)
_FOUND = r"(?:known|recorded|given|named|stated|cited)"
_NOT_FOUND = rf"(?:not (?:yet )?(?:been )?{_FOUND}|unknown)"
_IS = r"(?:is|are|was|were|remains?|stays?|has|have)"
_ISNT = r"(?:isn['’]t|aren['’]t|wasn['’]t|weren['’]t|hasn['’]t been|haven['’]t been)"
_NO_SOURCE = (
    r"(?:\b(?:no|none of the) (?:\w+ ){0,3}?(?:sources?|texts?|records?|journals?|articles?|"
    r"documents?|data)|"
    r"\b(?:nothing|nobody|no one)|"
    r"\b(?:sources|data) (?:do not|does not|don['’]t|doesn['’]t))"
)
_STARTS = r"(?:^|(?<=[,:(] )|(?<=\()|(?<= and )|(?<= but )|(?<=though )|(?<= while )|(?<= with )|(?<=whose ))"
_LIMITED = re.compile(
    r"(?:before|after|since|until|during|now|originally|currently|earlier|later|at first)\b|"
    r"today\b(?!['’]s)|(?:in|by|from|for) (?:\w+ ){0,3}?\d{4}",
)
_DENIED = re.compile(r"\bnot (?:true|the case|so) that ")
_BULLET = re.compile(r"^[-*] ")
_LABEL = re.compile(r"[a-z ]+: ")
_UNKNOWN_LINE = re.compile(r"\s*(?:not known|unknown): (.*)")
_JOINED = re.compile(r",? (?:and|or|nor) |, ")
_HOLDER = re.compile(
    r"(\bit|\bthing\d+|\b(?:the|its|that|this) pipeline)(?: (?:of|in|on) thing\d+)? (?:has|had|with) $"
)
_NAMED_LAST = re.compile(r"(?:\bwhose |\b(?:which|that) (?:has|had) )$")
_UNCLEAR = "unclear"
_MANY = re.compile(r"\b(?:sections|pipelines)\b")


@dataclass(frozen=True)
class _Claim:
    facts: set[str]
    about: str | None
    needs_source: bool = False


class _Grammar:
    def __init__(self, network: str | None) -> None:
        self.words = value_rules.fact_words(network)
        listed = value_rules.words_pattern(self.words)
        whose = r"(?:either )?(?:its |their |the |an? |any |either |thing\d+['’]s )?"
        self.item = rf"(?:{whose}(?:known |recorded |accepted |cited )?(?:{listed})\b|{'|'.join(_WHO.values())})"
        bare = rf"(?:{listed})\b"
        verb = r"(?: is| are| was| were| has| had|:)"
        joined = r"(?:,? (?:and|or|nor) |, )"
        more = rf"(?:{joined}{self.item})*"
        ends = (
            rf"(?=\s*$|:|\)| \(| - |"
            rf"(?:,|,? and|, but|,? (?:even )?though|,? although|,? while|,? however|,? because)"
            rf"(?! (?:(?:and |or |nor )?{self.item}(?!{verb})|before|after|since|until|at least|"
            rf"other than|except|apart|besides))(?=[ ,]))"
        )
        self.fact = re.compile(rf"\b({listed})\b")
        self.alone = re.compile(rf"(?P<list>{self.item}){_OBJECT}")
        self.nothing_gives = re.compile(
            rf"{_NO_SOURCE} (?:(?!maps?\b)\w+ ){{0,4}}?{_GIVES} (?:(?:or|and|nor) {_GIVES} |us )?"
            rf"(?P<list>{self.item}{more}){_OBJECT}{ends}"
        )
        self.not_known = re.compile(
            rf"{_STARTS}(?P<list>{self.item}{more}){_OBJECT}"
            rf"(?::? (?:{_IS} )?(?:still )?{_NOT_FOUND}| {_ISNT} {_FOUND})"
            rf"(?: for {_ABOUT})?{ends}"
        )
        self.is_not_known = re.compile(
            rf"\b(?:not known|unknown|not clear|unclear|do not know|don['’]t know|cannot tell|"
            rf"can['’]t tell) (?P<list>{self.item}{more}){_OBJECT}{ends}"
        )
        self.has_none = re.compile(
            rf"\b(?:no|neither) (?P<list>{self.item}(?:{joined}(?:{self.item}|{bare}))*)"
            rf"(?: (?:is |are |was |were )?(?:{_FOUND}|on record))?{_OBJECT}{ends}"
        )

        self.listed_none = re.compile(
            rf"^(?P<list>{self.item}{more}){_OBJECT}: (?:none|nothing|not given|{_NO_SOURCE})"
            rf"(?: {_FOUND}| {_GIVES}(?: (?:it|one|this))?)?\s*$"
        )

    def facts(self, listed: str) -> set[str]:
        return {self.words[word] for word in self.fact.findall(listed)} | {
            key for key, who in _WHO.items() if re.search(who, listed)
        }

    def claims(self, sentence: str) -> Iterator[_Claim]:
        line = _UNKNOWN_LINE.fullmatch(sentence)
        if line:
            yield from self._listed(line.group(1))
        none = self.listed_none.match(sentence)
        if none:
            listed = none.group("list")
            about = none.group("about") or _about_in(listed)
            yield _Claim(self.facts(listed), about, "source" in sentence)
        for pattern in (self.nothing_gives, self.not_known, self.is_not_known, self.has_none):
            for match in pattern.finditer(sentence):
                before = sentence[: match.start()]
                if _DENIED.search(before):
                    continue
                listed = match.group("list")
                about = match.group("about") or _about_in(listed) or _subject(before)
                if about != _UNCLEAR:
                    yield _Claim(self.facts(listed), about, pattern is self.nothing_gives)

    def _listed(self, line: str) -> Iterator[_Claim]:
        about = None
        for item in reversed(_JOINED.split(line)):
            match = self.alone.fullmatch(item.strip())
            if match:
                listed = match.group("list")
                about = match.group("about") or _about_in(listed) or about
                yield _Claim(self.facts(listed), about)


def _about_in(listed: str) -> str | None:
    match = re.search(rf"\b(?:who \w+|what) ({_ABOUT})\b|(thing\d+)['’]s ", listed)
    return (match.group(1) or match.group(2)) if match else None


def _subject(before: str) -> str | None:
    holder = _HOLDER.search(before)
    if holder:
        return holder.group(1)
    if _NAMED_LAST.search(before):
        kind = re.search(r"\b(?:section|pipeline) (?:whose|which has|that has) $", before)
        return next(iter(re.findall(r"thing\d+", before)[-1:]), None if kind else _UNCLEAR)
    if _MANY.search(before):
        return _UNCLEAR
    opening = re.match(r"(thing\d+)\b", _LABEL.sub("", before.lstrip(), count=1))
    return opening.group(1) if opening else None


def _spoken_of(about: str | None, things: dict[str, list[str]], read: Read) -> list[str]:
    asked = read.asked_about or []
    if about and about.startswith("thing"):
        return things.get(about, [])
    pipelines = [fid for fid in asked if read.features.get(fid, {}).get("kind") == "line"]
    if about and "pipeline" in about and "section" not in about:
        return asked if about != "its pipeline" and len(pipelines) == len(asked) else []
    if about and "section" in about and pipelines:
        return []
    return asked


def _held(fact: str, claim: _Claim, spoken_of: list[str], read: Read) -> bool:
    def gives(claim_id: str) -> bool:
        titles = [c.get("source_title") for c in objects_in(read.claims[claim_id], "citations")]
        return not claim.needs_source or any(title != BY_HAND for title in titles)

    return bool(spoken_of) and all(
        any(gives(cid) for cid in read.accepted(fid, fact)) for fid in spoken_of
    )


def held_but_said_unknown(text: str, read: Read) -> list[str]:
    names = things_named(read)
    text, said = marked(QUOTED.sub(" ", text), dict.fromkeys(names, "thing"))
    things = {word: names[name] for word, name in said.items()}
    grammar = _Grammar(read.network)
    found: list[str] = []
    for sentence in _SENTENCE_ENDS.split(text.lower()):
        sentence = _BULLET.sub("", sentence.strip())
        if _LIMITED.match(sentence):
            continue
        for claim in grammar.claims(sentence):
            spoken_of = _spoken_of(claim.about, things, read)
            found += [fact for fact in sorted(claim.facts) if _held(fact, claim, spoken_of, read)]
    return list(dict.fromkeys(found))
