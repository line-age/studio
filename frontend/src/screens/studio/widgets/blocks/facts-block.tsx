import { StatusWord } from "@/components/status-word"
import type { BlockOf } from "@/data/agent/widget-spec"

/**
 * What store holds about one thing (Figma `122:140`, "Pell Creek to Orrin"):
 * a fact per row, its value as it reads now and, at the row's right end, how
 * many sources say so ("2 sources", "1 map", "worked out" for a number
 * Studio computed). Unknown is the orange word, never a blank. Under the
 * rows, how many facts are Cited, Proposed and Unknown, each with its word.
 */
export function FactsBlock({ block }: { block: BlockOf<"facts"> }) {
  const summary = block.summary
  return (
    <div className="flex flex-col gap-2 px-2.5">
      <dl className="flex flex-col gap-2">
        {block.rows.map((row) => (
          <div key={row.label} className="flex items-baseline gap-2">
            <dt className="w-18 shrink-0 type-label text-muted-foreground @md/widget:w-28">
              {row.label}
            </dt>
            <dd className="flex min-w-0 flex-1 items-baseline gap-2">
              <span className="min-w-0 flex-1">
                {row.value === null ? (
                  <StatusWord kind="unknown" className="type-label" />
                ) : (
                  <span className="type-label text-strong-foreground">
                    {row.value}
                  </span>
                )}
              </span>
              {row.note ? (
                <span className="shrink-0 type-micro text-muted-foreground">
                  {row.note}
                </span>
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
      {summary ? (
        <p className="flex items-center gap-1.5 pt-0.5">
          <StatusWord kind="cited" />
          <span className="type-label text-muted-foreground">
            {summary.cited}
          </span>
          <StatusWord kind="proposed" />
          <span className="type-label text-muted-foreground">
            {summary.proposed}
          </span>
          <StatusWord kind="unknown" />
          <span className="type-label text-muted-foreground">
            {summary.unknown}
          </span>
        </p>
      ) : null}
    </div>
  )
}
