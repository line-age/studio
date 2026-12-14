import { StatusWord } from "@/components/status-word"
import type { BlockOf } from "@/data/agent/widget-spec"

/**
 * What store holds about one thing (Figma `122:140`, "Pell Creek to Orrin"):
 * a fact per row, its value as it reads now and how many sources say so.
 * Unknown is the orange word, never a blank.
 */
export function FactsBlock({ block }: { block: BlockOf<"facts"> }) {
  return (
    <dl className="flex flex-col gap-2 px-2.5">
      {block.rows.map((row) => (
        <div key={row.label} className="flex items-baseline gap-2">
          <dt className="w-20 shrink-0 type-label text-muted-foreground">
            {row.label}
          </dt>
          <dd className="flex min-w-0 flex-1 items-baseline gap-2">
            {row.value === null ? (
              <StatusWord kind="unknown" className="type-label" />
            ) : (
              <span className="min-w-0 truncate type-label text-strong-foreground">
                {row.value}
              </span>
            )}
            {row.note ? (
              <span className="shrink-0 type-micro text-muted-foreground">
                {row.note}
              </span>
            ) : null}
          </dd>
        </div>
      ))}
    </dl>
  )
}
