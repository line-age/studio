export interface Tag<T> {
  start: number
  end: number
  item: T
}

const MARK = "@"
const MENTION = /(?:^|\s)([@#])([^@#\n]*)$/

export function mentionAt(
  text: string,
  caret: number,
  tags: readonly Tag<unknown>[]
): { start: number; query: string } | null {
  const found = MENTION.exec(text.slice(0, caret))
  if (!found) return null
  const start = caret - found[2].length - 1
  return tags.some((tag) => tag.start <= start && start < tag.end)
    ? null
    : { start, query: found[2] }
}

export interface LostTag<T> {
  written: string
  item: T
}

function changed(before: string, after: string, caret: number) {
  const shorter = Math.min(before.length, after.length)
  const mostTail = Math.min(shorter, after.length - caret)
  let tail = 0
  while (
    tail < mostTail &&
    before[before.length - 1 - tail] === after[after.length - 1 - tail]
  )
    tail += 1
  let head = 0
  while (head < shorter - tail && before[head] === after[head]) head += 1
  return { head, tail }
}

export function afterEdit<T>(
  before: string,
  after: string,
  caret: number,
  tags: readonly Tag<T>[],
  lost: readonly LostTag<T>[] = []
): { tags: Tag<T>[]; lost: LostTag<T>[] } {
  const { head, tail } = changed(before, after, caret)
  const moved = after.length - before.length
  const kept: Tag<T>[] = []
  const gone: LostTag<T>[] = []
  for (const tag of tags) {
    if (tag.end <= head) kept.push(tag)
    else if (tag.start >= before.length - tail)
      kept.push({ ...tag, start: tag.start + moved, end: tag.end + moved })
    else
      gone.push({ written: before.slice(tag.start, tag.end), item: tag.item })
  }
  const put = after.slice(head, after.length - tail)
  const back = lost.flatMap(({ written, item }) => {
    const at = put.indexOf(written)
    return at === -1
      ? []
      : [{ start: head + at, end: head + at + written.length, item }]
  })
  const apart = back.filter(
    (tag, i) => !back.slice(0, i).some((other) => other.start === tag.start)
  )
  return {
    tags: [...kept, ...apart].sort((a, b) => a.start - b.start),
    lost: [...gone, ...lost],
  }
}

export function withTag<T>(
  text: string,
  tags: readonly Tag<T>[],
  { from, to, name, item }: { from: number; to: number; name: string; item: T }
): { text: string; tags: Tag<T>[]; caret: number } {
  const written = MARK + name
  const rest = text.slice(to)
  const gap = /^[\s.,;:!?]/.test(rest) ? "" : " "
  const next = text.slice(0, from) + written + gap + rest
  const tag = { start: from, end: from + written.length, item }
  const caret = tag.end + gap.length
  return {
    text: next,
    tags: [...afterEdit(text, next, caret, tags).tags, tag].sort(
      (a, b) => a.start - b.start
    ),
    caret,
  }
}

export function closedUp(
  before: string,
  after: string,
  caret: number,
  tags: readonly Tag<unknown>[]
): string {
  const at = caret - 1
  const closes =
    after.length === before.length + 1 &&
    /[.,;:!?)]/.test(after.charAt(at)) &&
    after.charAt(at - 1) === " " &&
    tags.some((tag) => tag.end === at - 1)
  return closes ? after.slice(0, at - 1) + after.slice(at) : after
}

export function tagToDelete<T>(
  tags: readonly Tag<T>[],
  caret: number,
  key: "Backspace" | "Delete"
): Tag<T> | undefined {
  return tags.find((tag) =>
    key === "Backspace"
      ? tag.start < caret && caret <= tag.end
      : tag.start <= caret && caret < tag.end
  )
}

export function asSent<T>(
  text: string,
  tags: readonly Tag<T>[]
): { words: string; tags: Tag<T>[] } {
  let words = ""
  let at = 0
  const sent: Tag<T>[] = []
  for (const tag of tags) {
    words += text.slice(at, tag.start)
    const start = words.length
    words += text.slice(tag.start + MARK.length, tag.end)
    sent.push({ ...tag, start, end: words.length })
    at = tag.end
  }
  words += text.slice(at)
  const lead = words.length - words.trimStart().length
  return {
    words: words.trim(),
    tags: sent.map((tag) => ({
      ...tag,
      start: tag.start - lead,
      end: tag.end - lead,
    })),
  }
}

export function segmentsOf<T>(
  text: string,
  tags: readonly Tag<T>[]
): { text: string; tag?: Tag<T> }[] {
  const out: { text: string; tag?: Tag<T> }[] = []
  let at = 0
  for (const tag of tags) {
    if (tag.start < at || tag.end > text.length) continue
    if (tag.start > at) out.push({ text: text.slice(at, tag.start) })
    out.push({ text: text.slice(tag.start, tag.end), tag })
    at = tag.end
  }
  if (at < text.length) out.push({ text: text.slice(at) })
  return out
}
