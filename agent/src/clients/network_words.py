"""What a line as a whole is called in each network. One entry per network, the same word
Studio shows (`frontend/src/data/network-words.ts`; a test holds them equal). A network
with no entry calls it a line, as Studio does. Tools and instructions say "line" only."""

from dataclasses import dataclass


@dataclass(frozen=True)
class LineWords:
    line: str
    also: tuple[str, ...] = ()


LINE_WORDS = {
    "gas": LineWords("pipeline", ("pipe line", "trunk line")),
    "electric": LineWords("line", ("power line", "transmission line")),
}
_NO_WORDS_YET = LineWords("line")


def line_word(network: str | None) -> str:
    return LINE_WORDS.get(network or "", _NO_WORDS_YET).line


def line_sentence(network: str | None) -> str:
    words = LINE_WORDS.get(network or "", _NO_WORDS_YET)
    also = " or ".join(f'"{word}"' for word in words.also)
    return (
        f'In this network a line is called a "{words.line}"'
        + (f" (people also say {also})" if also else "")
        + ": one named group of sections. What is drawn, filtered, selected or counted is "
        "sections, unless the person names a line or asks about lines as a whole."
    )


_STUDIO_KEYS = {"line": "pipeline", "proposed_line": "proposed_pipeline"}


def studio_key(name: str) -> str:
    """Studio's key for a thing a tool names in every network's word."""
    return _STUDIO_KEYS.get(name, name)
