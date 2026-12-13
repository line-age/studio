import { use, useState } from "react"

import { DoneAction, DoneLine } from "@/components/done-line"
import { StepDetails, type StepRow } from "@/components/step-details"
import { WaitingRow } from "@/components/waiting-row"
import { WorkingLine } from "@/components/working-line"
import type { SearchOffer } from "@/data/agent/answer"
import { sectionLabel } from "@/data/derive"

import { useStudioData } from "../studio-data"
import { useWords } from "../words-context"
import { AgentCards } from "./agent-cards"

/*
 * A search of our sources, offered before it runs (redesign Figma, Agent
 * actions board 1): a waiting row, since it costs money and minutes. Only
 * Search starts it; Not now spends nothing. While it runs it is the working
 * line, with cite's latest step and Esc to stop; then one done line that
 * opens to what cite was given and did, and what was found follows it.
 */

/** What a search's card says it read: "1931 and 1932". */
export function yearsWords(years: readonly number[]): string {
  if (years.length === 0) return "Nearest the first map that shows it"
  const [from, to] = [years[0], years[years.length - 1]]
  if (from === to) return String(from)
  return to === from + 1 ? `${from} and ${to}` : `${from} to ${to}`
}

/** What a search looks for, from the card's title: "The owner". */
function lookingFor(title: string): string | null {
  const what = title.replace(/^Search(ing|ed)? our sources for /, "")
  if (what === title) return null
  return what.charAt(0).toUpperCase() + what.slice(1)
}

type YearsBasis = NonNullable<SearchOffer["years_basis"]>

/** Why a search reads its years, in a note under them. */
export function yearsNote(
  basis: YearsBasis | null | undefined,
  years: readonly number[]
): string | null {
  if (!basis) return null
  if (basis.kind === "maps")
    return `The ${basis.without} map does not show the line; the ${basis.first} map does. These are the years just before it, when a line is most often reported.`
  if (basis.kind === "asked") {
    const same =
      basis.asked[0] === years[0] && basis.asked.at(-1) === years.at(-1)
    return same
      ? "The years you gave."
      : `From the years you gave, those nearest the ${basis.first} map: one search reads at most two.`
  }
  return `No earlier map to count back from, so the years nearest the ${basis.first} map.`
}

/**
 * What cite is given, each input with where it came from (Figma StepDetails,
 * `15:1474`, under the search's line): code chose them all, the notes say how.
 */
function givenRows(
  offer: SearchOffer,
  title: string,
  section: string,
  carries: string | null
): StepRow[] {
  const what = lookingFor(title)
  const towns =
    offer.places.length > 0
      ? offer.places.join(", ")
      : "None. It has no name to search by either."
  return [
    ...(what ? [{ label: "Looks for", value: what }] : []),
    ...(carries
      ? [
          {
            label: "Network",
            value: carries,
            note: "The network you are looking at.",
          },
        ]
      : []),
    { label: "Section", value: section },
    {
      label: "Years",
      value: yearsWords(offer.years),
      note: yearsNote(offer.years_basis, offer.years),
    },
    {
      label: "Towns",
      value: towns,
      note:
        offer.places.length === 0
          ? null
          : offer.from_line
            ? "Along the traced line: its two ends and the largest town it passes."
            : "You named them.",
    },
    ...offer.ruled_out.map((r) => ({
      label: "Not",
      value: r.value,
      note:
        r.by === "rejected"
          ? "Rejected earlier, so cite does not look for it again."
          : "You ruled it out.",
    })),
    {
      label: "Where",
      value: "The web, our list of sources only",
      note: `Up to ${offer.web_searches} searches and ${offer.pages} pages. Our corpus of the journals is not ready yet.`,
    },
  ]
}

export function AgentSearchCard({
  title,
  offer,
}: {
  /** The Agent's words: "Search our sources for the owner". */
  title: string
  offer: SearchOffer
}) {
  const { sectionById } = useStudioData()
  const w = useWords()
  const cards = use(AgentCards)
  const [pressed, setPressed] = useState(false)
  const run = cards.search(offer.id)
  const outcome = cards.outcome(offer.id)
  const section = sectionById.get(offer.section_id)
  const sectionWords = section
    ? section.name
      ? `${section.code} · ${section.name}`
      : sectionLabel(section)
    : offer.section_id.slice(0, 8)
  const busy = cards.start === null

  const carries = offer.line_type
    ? `${offer.line_type.charAt(0).toUpperCase()}${offer.line_type.slice(1)} ${w.lines}`
    : null
  const given = givenRows(offer, title, sectionWords, carries)
  const what = lookingFor(title) ?? "it"

  if (run?.state === "searching" || (pressed && !run)) {
    const steps = run?.state === "searching" ? run.steps : []
    return (
      <WorkingLine
        searching
        words={steps.at(-1) ?? title.replace(/^Search /, "Searching ")}
        onStop={cards.stop}
        stopLabel="Stop the search"
      />
    )
  }

  if (run?.state === "done") {
    const found = run.statements.filter((s) => s.kind === "finding").length
    const did = run.statements.filter((s) => s.kind === "search_step")
    return (
      <DoneLine
        icon="map"
        sentence={`Searched the web for ${what.toLowerCase()} · ${
          found === 0
            ? "nothing found"
            : `${found === 1 ? "1 passage" : `${found} passages`} found`
        }`}
        details={
          <StepDetails
            rows={[
              ...given,
              ...did.flatMap((step) => [
                { label: "Did", value: step.text },
                ...(step.queries ?? []).map((query) => ({
                  label: "Searched",
                  value: query,
                })),
              ]),
              {
                label: "Found",
                value:
                  found === 0
                    ? "Nothing"
                    : found === 1
                      ? "1 passage, below"
                      : `${found} passages, below`,
              },
            ]}
          />
        }
      />
    )
  }

  const closed =
    run?.state === "stopped"
      ? "Stopped. Nothing was found and nothing was written."
      : run?.state === "refused"
        ? `Not run. ${run.text}`
        : outcome?.state === "declined"
          ? `Not searched · ${what}. Ask again when you want it.`
          : null
  if (closed) {
    return (
      <DoneLine
        icon="map"
        sentence={closed}
        word={
          run?.state === "stopped" ? (
            <DoneAction
              onClick={() => cards.draft(`${title} again`)}
              label="Search again"
            >
              Search again
            </DoneAction>
          ) : undefined
        }
      />
    )
  }

  return (
    <WaitingRow
      label={title}
      title={title.replace(/^Search our sources for /, "Search the web for ")}
      detail={[
        "Paid · about 3 min",
        yearsWords(offer.years),
        offer.places.length > 0 ? offer.places.join(", ") : null,
      ]
        .filter(Boolean)
        .join(" · ")}
      action="Search"
      actionDisabled={!offer.ready || busy}
      onAction={() => {
        setPressed(true)
        // Not taken (the Agent was busy after all): back to waiting.
        const taken = cards.start?.(offer.id)
        if (taken instanceof Promise)
          void taken.then((ok) => {
            if (!ok) setPressed(false)
          })
      }}
      refuse="Not now"
      onRefuse={() => void cards.report?.(offer.id, "declined")}
      refuseDisabled={busy}
    >
      {!offer.ready && (
        <p className="type-label text-muted-foreground">
          Say a town it runs through or between, in your own words, and I search
          by it.
        </p>
      )}
      <div className="-ml-3 flex flex-col gap-1">
        <DoneLine
          sentence="What cite will be given"
          details={<StepDetails rows={given} />}
          word={
            offer.ready ? (
              <DoneAction
                onClick={() =>
                  cards.draft(`Search by ${offer.places.join(", ")}`)
                }
              >
                Change towns
              </DoneAction>
            ) : undefined
          }
        />
      </div>
    </WaitingRow>
  )
}
