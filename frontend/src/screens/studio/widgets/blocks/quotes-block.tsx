import { Icon } from "@/components/icons/icon"
import type { BlockOf } from "@/data/agent/widget-spec"

import { Quote } from "./quote"

/**
 * What the journals say (Figma `122:430`, "Journals"): the words searched
 * for as chips, where and when, then the best passages, each a source's words
 * on a thin rule with its date and page.
 */
export function QuotesBlock({
  block,
  onRemoveTerm,
}: {
  block: BlockOf<"quotes">
  /** Takes a searched word off, which searches again. */
  onRemoveTerm?: (term: string) => void
}) {
  return (
    <div className="flex flex-col gap-3 px-2.5">
      <div className="flex flex-col gap-1.5">
        <ul className="flex flex-wrap items-center gap-1.5">
          {block.terms.map((term, i) => (
            <li key={term} className="flex items-center gap-1.5">
              {i > 0 ? (
                <span className="type-label text-muted-foreground">and</span>
              ) : null}
              <span className="flex items-center gap-1 rounded-sm bg-primary-subtle px-1.5 py-0.5 type-label-strong text-strong-foreground">
                “{term}”
                {onRemoveTerm ? (
                  <button
                    type="button"
                    aria-label={`Remove “${term}”`}
                    onClick={() => onRemoveTerm(term)}
                    className="rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
                  >
                    <Icon name="close" className="size-3" />
                  </button>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
        <p className="flex gap-2 type-micro text-muted-foreground">
          <span className="flex-1">{block.scope}</span>
          <span>{block.shown}</span>
        </p>
      </div>
      {block.passages.map((p, i) => (
        <Quote
          key={`${p.source}-${p.date}-${i}`}
          {...p}
          match={p.match ?? undefined}
        />
      ))}
    </div>
  )
}
