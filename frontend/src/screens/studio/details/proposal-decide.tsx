import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { valueWords } from "@/data/evidence"
import type { ClaimEntry } from "@/data/schema"
import { NOT_SAVED } from "@/data/store/write"

import { useDecision } from "../panels/use-decision"

/**
 * Accept and Reject under a proposed claim in Details (Figma `224:1508`,
 * frame A). Accept makes it an accepted claim beside the others; Reject
 * leaves it out of Details and History. Nothing shows as done until it is
 * saved; a failure says why under the buttons, which work again. No Undo:
 * a decision cannot be taken back (plan 2026-12-18-001, KTD3).
 */
export function ProposalDecide({
  owner,
  ownerId,
  attribute,
  entry,
  index,
}: {
  /** Whose claim it is: a section's, or a pipeline's own. */
  owner: "section" | "pipeline"
  ownerId: string
  /** The fact: for the toast and the buttons' spoken names. */
  attribute: string
  /** The proposed claim. */
  entry: ClaimEntry
  /** Its place among the fact's proposals. */
  index: number
}) {
  const { busy, error, send } = useDecision()
  const at = {
    owner,
    ownerId,
    attribute,
    index,
    ...(entry.id ? { id: entry.id } : {}),
  }
  const value = valueWords(attribute, entry.value)
  const decide = async (verdict: "confirm" | "reject") => {
    const done = await send({ kind: "decide-claim", at, verdict })
    if (done)
      toast(
        verdict === "confirm"
          ? `Accepted ${value} for ${attribute}.`
          : `Rejected ${value} for ${attribute}.`
      )
  }
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-1.5">
        <Button
          size="xs"
          disabled={busy}
          aria-label={`Accept ${value} for ${attribute}`}
          onClick={() => void decide("confirm")}
        >
          <span className="max-w-40 truncate">Accept {value}</span>
        </Button>
        <Button
          size="xs"
          variant="outline"
          disabled={busy}
          aria-label={`Reject ${value} for ${attribute}`}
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
