import re

from src.answer.render import Read, feature_name, short_id

QUOTED = re.compile(r"[\"“][^\"”]*[\"”]")


def things_named(read: Read) -> dict[str, list[str]]:
    named: dict[str, list[str]] = {}
    for fid, feature in read.features.items():
        for name in {feature_name(feature), short_id(fid)}:
            named.setdefault(name, []).append(fid)
    return named


def marked(text: str, kinds: dict[str, str]) -> tuple[str, dict[str, str]]:
    if not kinds:
        return text, {}
    words = {name: f"{kind}{n}" for n, (name, kind) in enumerate(kinds.items())}
    longest = "|".join(re.escape(name) for name in sorted(kinds, key=len, reverse=True))

    def mark(match: re.Match[str]) -> str:
        ends = match.group(2) and re.match(r"\s+[A-Z]|\s*$", text[match.end() :])
        return words[match.group(1)] + (match.group(2) if ends else "")

    marked_text = re.sub(rf"(?<!\w)({longest})(?!\w)(\.?)", mark, text)
    return marked_text, {word: name for name, word in words.items()}
