import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"

import { emptyWords } from "@/components/empty-words"
import { QuotedWords } from "@/components/quoted-words"
import { Button } from "@/components/ui/button"
import { pipelineLabel, sectionLabel } from "@/data/derive"
import {
  requestDetails,
  useDetailLookup,
  useDetails,
} from "@/data/detail-store"
import { citationHref, citationSourceWords, roleWords } from "@/data/evidence"
import {
  byDay,
  editsBetween,
  historyOf,
  recordOf,
  timeline,
  timeWords,
  useVisitHistory,
  type HistoryOf,
  type TimelineItem,
} from "@/data/history"
import type { Citation } from "@/data/schema"

import { useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import { CitationLine } from "./citation-line"
import { DayHeading } from "./day-heading"
import { TimelineEntry } from "./timeline-entry"

/** Days shown at first, and added by each "Show older changes". */
const DAYS = 2

/** A claim's citations as link lines; a quote goes under its line, with where it is. */
function Citations({ citations }: { citations: readonly Citation[] }) {
  if (citations.length === 0) return null
  return (
    <ol aria-label="Citations" className="flex flex-col gap-0.75 py-0.5">
      {citations.map((citation, n) => (
        <CitationRow
          key={citation.id ?? n}
          number={n + 1}
          citation={citation}
        />
      ))}
    </ol>
  )
}

function CitationRow({
  number,
  citation,
}: {
  number: number
  citation: Citation
}) {
  return (
    <>
      <CitationLine
        number={number}
        role={roleWords(citation.role)}
        source={citationSourceWords(citation)}
        where={citation.quote ? undefined : citation.locator}
        href={citationHref(citation)}
      />
      {citation.quote && (
        <li>
          <QuotedWords
            quote={citation.quote.replace(/^"(.*)"$/, "$1")}
            source={citation.locator}
          />
        </li>
      )}
    </>
  )
}

/**
 * The right panel's History (Figma HistoryPanel `8:769`; R16): who changed
 * what, and when, about the thing Details reads, newest first and grouped
 * by day. For a section, and for a pipeline with its sections, it holds
 * every claim the data has, as the claim records who found, set or
 * accepted it, with its citations, and the section's links to other
 * sections; claims with no date come last, under "Undated". A set or a
 * selection lists the changes only, which store does not keep yet.
 */
export function HistoryPanel({
  of,
  head,
  now = new Date(),
}: {
  of: HistoryOf
  /** The thing's heading, as Details has it. */
  head: ReactNode
  /** The moment "Today" is read against; a test fixes it. */
  now?: Date
}) {
  const { network, source, sectionById } = useStudioData()
  const visit = useVisitHistory((s) => s.entries)
  const details = useDetailLookup()
  const entries = useDetails((s) => s.entries)
  const setClicked = useStudio((s) => s.setClicked)
  const setTab = useStudio((s) => s.setRightTab)
  const drawEarlierLine = useStudio((s) => s.drawEarlierLine)
  const [days, setDays] = useState(DAYS)
  useEffect(() => () => drawEarlierLine(null), [drawEarlierLine])
  const recorded = of.kind === "section" || of.kind === "pipeline"
  // The sections whose detail the record needs: read when History opens.
  const recordKind = recorded ? of.kind : null
  const recordId = recorded ? of.id : null
  const ids = useMemo(
    () =>
      recordKind === "section" && recordId
        ? [recordId]
        : recordKind === "pipeline"
          ? network.sections
              .filter((s) => s.pipelineId === recordId)
              .map((s) => s.id)
          : [],
    [recordKind, recordId, network.sections]
  )
  useEffect(() => {
    requestDetails(ids, { urgent: true })
  }, [ids])
  if (source === "store" && !recorded) {
    return (
      <>
        {head}
        <p className="px-3.5 pt-3 type-label text-muted-foreground">
          History is not kept here yet.
        </p>
      </>
    )
  }
  const reading = (id: string) => {
    const status = entries[id]?.status
    return status === "ready" ? undefined : status
  }
  const items = timeline(
    historyOf([...network.history, ...visit], of, network),
    recordOf(of, network, details, reading)
  )
  const grouped = byDay(items, now)
  const nameOf = (thing: TimelineItem["thing"]) => {
    if (thing.kind === "section") {
      const section = sectionById.get(thing.id)
      return section ? sectionLabel(section) : thing.id
    }
    const pipeline = network.pipelines.find((p) => p.id === thing.id)
    return pipeline ? pipelineLabel(pipeline) : thing.id
  }
  const toOf = (to: TimelineItem["to"]) => {
    if (to === undefined) return undefined
    if ("words" in to) return to.words
    if (to.kind === "pipeline") return nameOf(to)
    return (
      <button
        type="button"
        className="rounded-sm text-left text-link outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        onClick={() => {
          if (setClicked({ kind: "section", id: to.id })) setTab("details")
        }}
      >
        {nameOf(to)}
      </button>
    )
  }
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
              {day.entries.map((item, i) => (
                <TimelineEntry
                  key={item.id}
                  kind={item.kind}
                  who={item.who}
                  verb={item.verb}
                  fact={item.fact}
                  thing={nameOf(item.thing)}
                  to={toOf(item.to)}
                  toVerb={item.toVerb}
                  value={item.value}
                  period={item.period}
                  replaced={item.replaced}
                  found={item.found}
                  time={item.at && item.timed ? timeWords(item.at) : undefined}
                  joined={i < day.entries.length - 1}
                  onPoint={
                    item.replacedLine &&
                    ((on) =>
                      drawEarlierLine(on ? (item.replacedLine ?? null) : null))
                  }
                >
                  {item.citations && <Citations citations={item.citations} />}
                  {item.reading === "loading" && (
                    <p className="type-micro text-muted-foreground">
                      Reading the sources
                    </p>
                  )}
                  {item.reading === "failed" && (
                    <div className="flex items-center gap-1.5">
                      <p className="type-micro text-muted-foreground">
                        Could not read the sources.
                      </p>
                      <Button
                        variant="outline"
                        size="xs"
                        onClick={() =>
                          requestDetails([item.thing.id], { again: true })
                        }
                      >
                        Try again
                      </Button>
                    </div>
                  )}
                </TimelineEntry>
              ))}
            </ol>
          </section>
        ))}
        {grouped.length > days && (
          <button
            type="button"
            className="mt-1 rounded-sm type-micro text-link outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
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
