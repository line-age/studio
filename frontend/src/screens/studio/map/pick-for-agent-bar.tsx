import { Button } from "@/components/ui/button"
import { formatCount } from "@/data/derive"
import { cn } from "@/lib/utils"

import { useStudio } from "../studio-store"
import { MAP_BAR_ARRIVE, MAP_GAP, MAP_SURFACE } from "./map-control"

/**
 * While sections are picked on the map for the question ("Pick on the map"):
 * where the selection bar stands, one pill that says what a click does, how
 * many the question carries, and Done. Esc ends it too.
 */
export function PickForAgentBar({ count }: { count: number }) {
  const done = useStudio((s) => s.setAgentPicking)
  return (
    <div className="pointer-events-none absolute top-3 right-13.5 left-3 flex justify-center">
      <div data-glide className="flex max-w-full min-w-0">
        <div
          role="group"
          aria-label="Pick on the map"
          className={cn(
            MAP_SURFACE,
            MAP_GAP,
            MAP_BAR_ARRIVE,
            "pointer-events-auto flex max-w-full min-w-0 items-center p-1 pl-3 whitespace-nowrap"
          )}
        >
          <p
            role="status"
            className="min-w-0 truncate type-label text-foreground"
          >
            Click a section to add it to the question, or take it off ·{" "}
            <span className="type-label-strong text-strong-foreground">
              {formatCount(count)} on it
            </span>
          </p>
          <Button size="sm" onClick={() => done(false)}>
            Done
          </Button>
        </div>
      </div>
    </div>
  )
}
