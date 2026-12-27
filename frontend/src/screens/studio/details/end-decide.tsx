import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { NOT_SAVED } from "@/data/store/write"

import { useDecision } from "../panels/use-decision"

/**
 * Confirm and Reject under a proposed end in Details (Figma board H,
 * `513:6581`). Confirm makes the line traced as gone the section's end;
 * Reject leaves the section with no end. Nothing shows as done until it is
 * saved; a failure says why under the buttons, which work again.
 */
export function EndDecide({
  sectionId,
  endId,
  section,
  gone,
}: {
  sectionId: string
  /** The proposed link. */
  endId: string
  /** The section's name, for the toast and the buttons' spoken names. */
  section: string
  /** How the line traced as gone is called: "Line gone by 1955". */
  gone: string
}) {
  const { busy, error, send } = useDecision()
  const decide = async (verdict: "confirm" | "reject") => {
    const done = await send({ kind: "decide-end", sectionId, endId, verdict })
    if (done)
      toast(
        verdict === "confirm"
          ? `Confirmed the end of ${section}.`
          : `Rejected the proposed end of ${section}.`
      )
  }
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-1.5">
        <Button
          size="xs"
          disabled={busy}
          aria-label={`Confirm that ${gone} ends ${section}`}
          onClick={() => void decide("confirm")}
        >
          Confirm
        </Button>
        <Button
          size="xs"
          variant="outline"
          disabled={busy}
          aria-label={`Reject that ${gone} ends ${section}`}
          onClick={() => void decide("reject")}
        >
          Reject
        </Button>
      </div>
      {error && (
        <p role="alert" className="type-micro text-destructive">
          {error.startsWith(NOT_SAVED) ? error : `${NOT_SAVED} ${error}`}
        </p>
      )}
    </div>
  )
}
