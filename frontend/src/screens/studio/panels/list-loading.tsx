import { Icon } from "@/components/icons/icon"
import { IconButton } from "@/components/icon-button"
import { SkeletonList } from "@/components/skeleton-list"

import { useWords } from "../words-context"

/**
 * The left list while the network is read: its heading as it will be, with
 * search off, and rows pulsing where All sections, Unplaced and the
 * pipelines will be.
 */
export function ListLoading() {
  const w = useWords()
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-9 shrink-0 items-center gap-1.5 pr-1.5 pl-3">
        <h2 className="min-w-0 flex-1 truncate type-body-strong text-strong-foreground">
          Network
        </h2>
        <IconButton label={`Search ${w.lines}`} className="size-6" disabled>
          <Icon name="search" className="size-4" />
        </IconButton>
      </div>
      <div
        role="status"
        className="min-h-0 flex-1 overflow-hidden px-1.5 pb-1.5"
      >
        <span className="sr-only">Loading the network</span>
        <SkeletonList />
      </div>
    </div>
  )
}
