/**
 * What a done line opens to (Figma StepDetails, `15:1474`): a label in small
 * capitals, then the value. For a search: what was looked for, the years,
 * the towns, where, what was found. For "Read": the things read.
 */
/** One pair of a step's details. */
export interface StepRow {
  label: string
  value: string
  note?: string | null
}

export function StepDetails({
  rows,
}: {
  /**
   * Each pair, in order. A value may be long; it is cut with an ellipsis.
   * A note (where the value came from) wraps under it, in grey.
   */
  rows: readonly StepRow[]
}) {
  return (
    <dl className="flex flex-col gap-0.75 py-0.5 pl-6">
      {rows.map((row, i) => (
        <div key={i} className="flex items-start gap-2">
          <dt className="w-19 shrink-0 type-micro-strong text-muted-foreground uppercase">
            {row.label}
          </dt>
          <dd className="flex min-w-0 flex-1 flex-col">
            <span className="truncate type-meta text-foreground">
              {row.value}
            </span>
            {row.note && (
              <span className="type-meta text-muted-foreground">
                {row.note}
              </span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  )
}
