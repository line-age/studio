import { useState } from "react"

import { Badge } from "@/components/ui/badge"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import type { JournalPage } from "@/data/agent/answer"

const LINK =
  "rounded-sm type-label text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"

type Snippet = JournalPage["snippets"][number]

/**
 * A page's own words with what matched in bold: at the places the search gave,
 * never found again in the text. Places count characters, not UTF-16 units.
 */
function SnippetWords({ snippet }: { snippet: Snippet }) {
  const letters = Array.from(snippet.text)
  const words = (from: number, to?: number) => letters.slice(from, to).join("")
  const after = snippet.spans.at(-1)?.[1] ?? 0
  return (
    <p className="type-micro text-muted-foreground">
      {snippet.spans.map(([from, to], i) => (
        <span key={from}>
          {words(snippet.spans[i - 1]?.[1] ?? 0, from)}
          <strong className="font-semibold text-strong-foreground">
            {words(from, to)}
          </strong>
        </span>
      ))}
      {words(after)}
    </p>
  )
}

function PageRow({ page }: { page: JournalPage }) {
  const [best, ...rest] = page.snippets
  const name = page.page ? `${page.title}, p. ${page.page}` : page.title
  return (
    <li className="flex flex-col gap-0.5">
      <span className="flex items-baseline gap-2">
        <span className="min-w-0 flex-1 type-label text-foreground">
          {name}
        </span>
        {page.opened ? <Badge variant="secondary">Opened</Badge> : null}
        <a
          href={page.url}
          target="_blank"
          rel="noreferrer"
          aria-label={`Open ${name} (opens in a new tab)`}
          className={LINK}
        >
          Open
        </a>
      </span>
      {best ? <SnippetWords snippet={best} /> : null}
      {rest.length > 0 ? (
        <Collapsible>
          <CollapsibleTrigger
            className={LINK}
            aria-label={`${rest.length} more from ${name}`}
          >
            {rest.length} more
          </CollapsibleTrigger>
          <CollapsibleContent className="flex flex-col gap-1 pt-1">
            {rest.map((snippet) => (
              <SnippetWords key={snippet.text} snippet={snippet} />
            ))}
          </CollapsibleContent>
        </Collapsible>
      ) : null}
    </li>
  )
}

/**
 * The pages of our journals a search listed, folded, the best first (Figma
 * `132:433`). Each mentions the name or a town: where to look, never evidence.
 */
export function JournalPages({
  pages,
}: {
  /** As the Agent sent them, at most ten. */
  pages: readonly JournalPage[]
}) {
  const [open, setOpen] = useState(false)
  if (pages.length === 0) return null
  const which = pages.length === 1 ? "the page" : `the ${pages.length} pages`
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger className={LINK}>
        {open ? "Hide" : "Show"} {which}
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ol className="mt-1.5 flex flex-col gap-2.5 border-l-2 border-border-subtle pl-2">
          {pages.map((page) => (
            <PageRow key={page.url} page={page} />
          ))}
        </ol>
      </CollapsibleContent>
    </Collapsible>
  )
}
