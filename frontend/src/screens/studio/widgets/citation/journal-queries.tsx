import { useState } from "react"

import type { JournalQuery } from "@/data/agent/answer"
import { plural } from "@/data/derive"

import { CardHeading, LINK } from "./card-frame"

/** How many questions show before "Show all": a long search asks many. */
const SHOWN = 5

const STEP: Record<
  Exclude<NonNullable<JournalQuery["step"]>, "two_towns" | "town_and_fact">,
  string
> = {
  name: "Its name",
  name_and_town: "Its name with one of its towns",
  town_and_line: "A town with a word for a line",
  wider_years: "A town with a word for a line",
  town_alone: "A town alone",
}

/** "A", "A or B", "A, B or 3 more": the words any one of which was enough. */
function eitherWords(group: readonly string[]): string {
  if (group.length <= 2) return group.join(" or ")
  const more = group.length - 2
  return `${group[0]}, ${group[1]} or ${more} more`
}

/** A question in words: code's by its step, the Agent's by what it asked for. */
function queryWords(query: JournalQuery): string {
  const years = `${query.years[0]} to ${query.years[1]}`
  if (query.step === "two_towns")
    return `${query.together.map(([town]) => town).join(" with ")}, in one passage`
  if (query.step === "town_and_fact")
    return `A town with a word for a line and ${eitherWords(query.together[2] ?? [])}`
  if (query.step)
    return query.step === "wider_years"
      ? `${STEP[query.step]}, ${years}`
      : STEP[query.step]
  const asked = query.together.map(eitherWords).join(" with ")
  const without = query.without.length
    ? `, not ${query.without.join(" or ")}`
    : ""
  return `${asked}${without}, ${years}`
}

/** Who asked what, under the list: code first, then the Agent. */
function byWords(queries: readonly JournalQuery[]): string {
  const code = queries.filter((q) => q.by === "code").length
  const agent = queries.length - code
  if (agent === 0) return "Asked before any page was read."
  if (code === 0) return "Asked by the Agent from what it read."
  return `The first ${code === 1 ? "one" : code} before any page was read; the last ${agent === 1 ? "one" : agent} by the Agent, from what it read.`
}

/**
 * Every question a search put to our journals, each with what it matched, so
 * "nothing found" shows what was tried (Figma `623:1270`).
 */
export function JournalQueries({
  queries,
}: {
  /** In the order they were asked. */
  queries: readonly JournalQuery[]
}) {
  const [all, setAll] = useState(false)
  if (queries.length === 0) return null
  return (
    <div className="flex flex-col gap-1.5">
      <CardHeading>Asked our journals</CardHeading>
      <ul className="flex flex-col gap-1">
        {(all ? queries : queries.slice(0, SHOWN)).map((query, i) => (
          <li
            key={`${queryWords(query)}-${i}`}
            className="flex items-baseline justify-between gap-3 type-micro text-muted-foreground"
          >
            <span className="min-w-0">{queryWords(query)}</span>
            <span className="shrink-0 tabular-nums">
              {plural(query.passages, "passage")}
            </span>
          </li>
        ))}
      </ul>
      {!all && queries.length > SHOWN ? (
        <button
          type="button"
          onClick={() => setAll(true)}
          className={`self-start ${LINK}`}
        >
          Show all {queries.length} questions
        </button>
      ) : null}
      <p className="type-micro text-muted-foreground">{byWords(queries)}</p>
    </div>
  )
}
