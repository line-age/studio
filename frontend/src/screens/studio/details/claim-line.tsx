import { StatusWord } from "@/components/status-word"

/**
 * What heads a claim's sources (Figma `387:3378`): its value where the row
 * above does not say it already, its state word in its colour, and the
 * period it holds for.
 */
export function ClaimLine({
  value,
  state,
  period,
}: {
  /** Left out when the row above already says it. */
  value?: string
  state: "cited" | "proposed" | "by hand"
  /** "by 1947", "from 1953"; none when the source gives no period. */
  period?: string
}) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-1.5 type-meta text-muted-foreground">
      {value && (
        <span className="min-w-0 type-label-strong break-words text-strong-foreground">
          {value}
        </span>
      )}
      {state === "by hand" ? (
        <span>Entered by hand</span>
      ) : (
        <StatusWord kind={state} />
      )}
      {period && <span>{period}</span>}
    </p>
  )
}
