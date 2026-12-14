import type { BlockOf } from "@/data/agent/widget-spec"

/** Numbered sentences (Figma `115:1700`, "Steps"): Help's how-to. */
export function StepsBlock({ block }: { block: BlockOf<"steps"> }) {
  return (
    <ol className="flex flex-col gap-1.5 px-2.5">
      {block.steps.map((step, i) => (
        <li key={step} className="flex gap-2 type-label text-foreground">
          <span className="w-3 shrink-0 text-right text-muted-foreground tabular-nums">
            {i + 1}
          </span>
          <span className="min-w-0 flex-1">{step}</span>
        </li>
      ))}
    </ol>
  )
}
