import type { ComponentProps } from "react"

import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

/** How a section is linked to another, in words (Figma section 30, board D). */
export const LINK_WORDS = {
  same_as: "Same as",
  overlaps: "Overlaps",
  cut_from: "Cut from",
  cut_into: "Cut into",
} as const

/**
 * One link from a section to another section, read only: the relation, the
 * other section, which a click opens, and whether a person confirmed the
 * link or a tool only proposes it. Deciding on it is not done here.
 */
export function SectionLinkRow({
  relation,
  name,
  code,
  proposed = false,
  className,
  ...props
}: Omit<ComponentProps<"div">, "children"> & {
  /** How the two are linked. */
  relation: keyof typeof LINK_WORDS
  /** The other section's name, or its code when no source names it. */
  name: string
  /** The other section's code, shown under its name. */
  code: string
  /** Only proposed; otherwise a person confirmed it. */
  proposed?: boolean
}) {
  return (
    <div
      className={cn(
        "flex cursor-default items-start gap-2 border-b border-border-subtle py-1.5 pr-3 pl-12.5 transition-colors duration-100 select-none hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-solid",
        className
      )}
      {...props}
    >
      <span className="mt-0.5 w-18 shrink-0 truncate type-ui-xs text-muted-foreground">
        {LINK_WORDS[relation]}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate type-ui-sm text-link">{name}</span>
        <span className="flex items-center gap-1.5 type-ui-xs text-muted-foreground">
          {code}
          {proposed ? (
            <Badge variant="ai">Proposed</Badge>
          ) : (
            <span>· Confirmed</span>
          )}
        </span>
      </span>
    </div>
  )
}
