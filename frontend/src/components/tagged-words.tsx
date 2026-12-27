import { Icon, type IconName } from "@/components/icons/icon"
import type { QuestionTag } from "@/data/question-tags"
import { segmentsOf } from "@/lib/tagged-text"

const ICON: Record<QuestionTag["kind"], IconName> = {
  section: "section",
  sections: "layers",
  pipeline: "branch",
}

export function TaggedWords({
  words,
  tags,
}: {
  words: string
  tags: readonly QuestionTag[]
}) {
  return segmentsOf(
    words,
    tags.map((tag) => ({ start: tag.start, end: tag.end, item: tag }))
  ).map(({ text, tag }, i) => {
    if (!tag) return text
    const first = text.split(" ", 1)[0]
    return (
      <span key={i} data-tag className="type-body-strong">
        <span className="whitespace-nowrap">
          <Icon
            name={ICON[tag.item.kind]}
            className="mr-0.5 inline size-3.5 align-[-0.15em]"
          />
          {first}
        </span>
        {text.slice(first.length)}
      </span>
    )
  })
}
