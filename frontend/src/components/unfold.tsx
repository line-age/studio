import type { ReactNode } from "react"

import { Collapsible, CollapsibleContent } from "@/components/ui/collapsible"

/** Shows and hides what it holds by growing and shrinking to its height. */
export function Unfold({
  open,
  children,
}: {
  /** Whether what it holds shows. */
  open: boolean
  children: ReactNode
}) {
  return (
    <Collapsible open={open}>
      <CollapsibleContent className="h-(--collapsible-panel-height) overflow-hidden transition-[height,opacity] duration-200 ease-out data-ending-style:h-0 data-ending-style:opacity-0 data-starting-style:h-0 data-starting-style:opacity-0 motion-reduce:transition-opacity">
        {children}
      </CollapsibleContent>
    </Collapsible>
  )
}
