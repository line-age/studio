import { DoneLine } from "@/components/done-line"
import type { AgentAnswerRef, AgentStatement } from "@/data/agent/answer"

/*
 * Every source an answer rests on, once each, as one done line that opens to
 * the list ("Used 2 sources"). A source opens the claim it was cited for.
 */
export function AgentSources({
  statements,
  open,
}: {
  statements: readonly AgentStatement[]
  open: (ref: AgentAnswerRef) => void
}) {
  const sources = new Map<string, AgentAnswerRef>()
  for (const statement of statements)
    for (const ref of statement.refs)
      if (ref.type === "claim" && ref.source && !sources.has(ref.source))
        sources.set(ref.source, ref)
  if (sources.size === 0) return null
  return (
    <DoneLine
      sentence={`Used ${sources.size} ${sources.size === 1 ? "source" : "sources"}`}
      details={
        <ul aria-label="Sources" className="flex flex-col gap-0.75 py-0.5 pl-6">
          {[...sources].map(([source, ref]) => (
            <li key={source}>
              <button
                type="button"
                onClick={() => open(ref)}
                className="rounded-sm text-left type-meta text-foreground outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                {source}
              </button>
            </li>
          ))}
        </ul>
      }
    />
  )
}
