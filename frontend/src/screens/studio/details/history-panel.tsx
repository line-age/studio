import { useEffect, useRef, useState } from "react"

import { emptyWords } from "@/components/empty-words"
import { pipelineLabel, sectionLabel } from "@/data/derive"
import {
  byDay,
  editsBetween,
  historyOf,
  timeWords,
  useVisitHistory,
  type HistoryOf,
} from "@/data/history"
import type { HistoryEntry } from "@/data/schema"

import { useStudioData } from "../studio-data"
import { DayHeading } from "./day-heading"
import { PanelName } from "./panel-name"
import { TimelineEntry } from "./timeline-entry"

/** Days shown at first, and added by each "Show older changes". */
const DAYS = 2

/**
 * The right panel's History (Figma HistoryPanel `8:769`; R16): who changed
 * what, and when, about the thing Details reads, newest first and grouped
 * by day. A pipeline's History holds its sections' changes too. Only the
 * sample has a history yet: elsewhere it says so.
 */
export function HistoryPanel({
  of,
  name,
  kind,
  now = new Date(),
}: {
  of: HistoryOf
  /** The thing's name, as Details heads it. */
  name: string
  /** What it is: "Section · S-0140", "Pipeline · 5 sections". */
  kind: string
  /** The moment "Today" is read against; a test fixes it. */
  now?: Date
}) {
  const { network, source, sectionById } = useStudioData()
  const visit = useVisitHistory((s) => s.entries)
  const [days, setDays] = useState(DAYS)
  const head = <PanelName name={name} kind={kind} />
  if (source === "store") {
    return (
      <>
        {head}
        <p className="px-3.5 pt-3 type-label text-muted-foreground">
          History is not kept here yet.
        </p>
      </>
    )
  }
  const entries = historyOf([...network.history, ...visit], of, network)
  const grouped = byDay(entries, now)
  const nameOf = (thing: HistoryEntry["thing"]) => {
    if (thing.kind === "section") {
      const section = sectionById.get(thing.id)
      return section ? sectionLabel(section) : thing.id
    }
    const pipeline = network.pipelines.find((p) => p.id === thing.id)
    return pipeline ? pipelineLabel(pipeline) : thing.id
  }
  const whoOf = (who: HistoryEntry["who"]) =>
    who.kind === "you"
      ? "You"
      : who.kind === "agent"
        ? "The Agent"
        : (who.name ?? "Someone")
  return (
    <>
      {head}
      <div className="px-3.5 pb-3.5">
        {grouped.length === 0 && (
          <p className="pt-3 type-label text-muted-foreground">
            {emptyWords.nothingYet("changes")}
          </p>
        )}
        {grouped.slice(0, days).map((day) => (
          <section key={day.day} aria-label={day.day}>
            <DayHeading day={day.day} />
            <ol>
              {day.entries.map((entry, i) => (
                <TimelineEntry
                  key={entry.id}
                  kind={
                    entry.who.kind === "agent"
                      ? "agent"
                      : entry.fact
                        ? "person"
                        : "sections"
                  }
                  who={whoOf(entry.who)}
                  verb={entry.verb}
                  fact={entry.fact}
                  thing={nameOf(entry.thing)}
                  to={entry.to ? nameOf(entry.to) : undefined}
                  value={entry.value}
                  time={timeWords(new Date(entry.at))}
                  joined={i < day.entries.length - 1}
                />
              ))}
            </ol>
          </section>
        ))}
        {grouped.length > days && (
          <button
            type="button"
            className="pt-3 type-micro text-link hover:underline"
            onClick={() => setDays((n) => n + DAYS)}
          >
            Show older changes
          </button>
        )}
      </div>
    </>
  )
}

/**
 * Keeps what a person changes in this visit for History: each new read of
 * the network is compared with the one before. Mounted with the right
 * panel, which stays mounted while it is closed.
 */
export function useRecordVisitEdits() {
  const { network } = useStudioData()
  const add = useVisitHistory((s) => s.add)
  const before = useRef(network)
  useEffect(() => {
    if (before.current === network) return
    const made = editsBetween(before.current, network, new Date())
    before.current = network
    if (made.length > 0) add(made)
  }, [network, add])
}
