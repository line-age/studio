import { use, useState } from "react"

import { DoneLine } from "@/components/done-line"
import {
  ATTRIBUTE_LABEL,
  type AgentStatement,
  type JournalsSearched,
  type SearchOffer,
} from "@/data/agent/answer"
import { BUILD_DATE_ATTRIBUTE, plural, sectionLabel } from "@/data/derive"
import { valueWords } from "@/data/evidence"
import { factLabel } from "@/data/fact-catalogue"
import type { SearchChange } from "@/data/question"
import type { Section } from "@/data/schema"

import { useStudioData } from "../studio-data"
import { SearchCard, type Given } from "../widgets/citation/search-card"
import {
  SearchTerms,
  type RowNote,
  type SearchFact,
} from "../widgets/citation/search-terms"
import { useWords } from "../words-context"
import { AgentCards } from "./agent-cards"

/*
 * A search of our journals, offered before it runs: the citation search card
 * of the redesign (Figma `132:433`). What it finds follows it in the thread.
 */

/** What a search's card says it read: "1931 and 1932". */
export function yearsWords(years: readonly number[]): string {
  if (years.length === 0)
    return "The five years up to the first map that shows it"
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
export function yearsNote(basis: YearsBasis | null | undefined): string | null {
  if (!basis) return null
  if (basis.kind === "maps")
    return `The ${basis.without} map does not show the line; the ${basis.first} map does.`
  if (basis.kind === "asked") return "The years you gave."
  return `The ${basis.first} map shows the line, and there is no earlier map to count back from.`
}

/** A fact by store's key, as Details names it: when it was built is Build date. */
const nameOf = (key: string): string =>
  key === "status"
    ? BUILD_DATE_ATTRIBUTE
    : (ATTRIBUTE_LABEL[key] ?? factLabel(key))

const heldIn = (section: Section | undefined, label: string) =>
  section?.values.find((v) => v.attribute === label)

/** "Owner", "3 facts", or "" when every one was taken off. */
const factsTitle = (names: readonly string[]): string =>
  names.length > 1 ? `${names.length} facts` : (names[0] ?? "")

/** What the search is given that is not the person's to change on the card. */
function givenOf(
  offer: SearchOffer,
  facts: readonly string[],
  carries: string | null
): Given[] {
  return [
    ...(offer.name
      ? [
          {
            label: "Name",
            values: [offer.name],
            note: "Pages that name it come first.",
          },
        ]
      : []),
    ...(carries
      ? [
          {
            label: "Network",
            values: [carries],
            note: "The network you are looking at.",
          },
        ]
      : []),
    ...offer.ruled_out
      .filter((r) => facts.includes(r.attribute))
      .map((r) => ({
        label: "Not",
        values: [r.value],
        note:
          r.by === "rejected"
            ? "Rejected earlier, so the Agent does not look for it again."
            : "You ruled it out.",
      })),
  ]
}

function factsNote(offer: SearchOffer, facts: readonly string[]): string {
  const left = (offer.left_out ?? []).map(nameOf)
  return [
    facts.length === 0
      ? "Nothing to look for yet."
      : facts.length > 1
        ? "Any of them. Each one a page gives is its own finding."
        : null,
    left.length > 0
      ? `${left.join(", ")} cannot be searched for yet, so ${left.length === 1 ? "it is" : "they are"} left out.`
      : null,
  ]
    .filter(Boolean)
    .join(" ")
}

function yearsRowNote(offer: SearchOffer, changed?: number[]): RowNote {
  if (!changed)
    return {
      text:
        yearsNote(offer.years_basis) ??
        (offer.years.length === 0
          ? "None given: the years up to the first map that shows it."
          : ""),
    }
  const before = offer.years.length > 0 ? yearsWords(offer.years) : null
  return {
    text:
      changed.length === 0
        ? "No years: it reads the five up to the first map that shows it."
        : `Changed by you.${before ? ` It was ${before}.` : ""}`,
    back: before ? `Back to ${before}` : undefined,
  }
}

function townsRowNote(offer: SearchOffer, changed?: string[]): RowNote {
  const towns = changed ?? offer.places
  if (towns.length === 0 && !canSearchWith(offer, towns))
    return {
      text: "None, and it has no name to search by either. Add a town it runs through.",
      back: offer.places.length > 0 ? "Back to the first towns" : undefined,
    }
  if (!changed)
    return {
      text:
        towns.length === 0
          ? "None. It is searched by its name."
          : offer.from_line
            ? "Found along the line. Any one on a page is enough."
            : "Named by you. Any one on a page is enough.",
    }
  const off = offer.places.filter((town) => !towns.includes(town))
  return {
    text: [
      off.length > 0 ? `You took ${off.join(", ")} off.` : null,
      towns.length === 0
        ? "It is searched by its name."
        : "Any one on a page is enough.",
    ]
      .filter(Boolean)
      .join(" "),
    back:
      offer.places.length === 0
        ? undefined
        : offer.from_line
          ? "Back to the line's towns"
          : "Back to the towns you named",
  }
}

/** A search needs a town or a name; an older offer that was ready needs neither. */
const canSearchWith = (offer: SearchOffer, towns: readonly string[]): boolean =>
  towns.length > 0 ||
  Boolean(offer.name) ||
  (offer.ready && offer.places.length === 0)

const same = <T,>(a: readonly T[], b: readonly T[]): boolean =>
  a.length === b.length && a.every((item, i) => item === b[i])

/** Only what differs from the offer, so an untouched card sends nothing. */
function changeFrom(
  offer: SearchOffer,
  { attributes, years, places }: SearchChange
): SearchChange | undefined {
  const change = {
    ...(attributes && !same(attributes, offer.attributes) && { attributes }),
    ...(years && !same(years, offer.years) && { years }),
    ...(places && !same(places, offer.places) && { places }),
  }
  return Object.keys(change).length > 0 ? change : undefined
}

/**
 * What a search did, a line each. The journals' own line is the card's counts;
 * an answer saved when a search read the web lists its searches too.
 */
function didLines(statements: readonly AgentStatement[]): string[] {
  return statements
    .filter((s) => s.kind === "search_step" && !s.journals)
    .flatMap((step) => [step.text, ...(step.queries ?? [])])
}

const passages = (n: number) => plural(n, "passage")

/** "463 passages · 10 pages listed · 5 opened", as far as they are known. */
function countsWords(journals: JournalsSearched | undefined): string {
  if (!journals) return ""
  return [
    passages(journals.passages),
    `${plural(journals.listed, "page")} listed`,
    journals.opened == null ? null : `${journals.opened} opened`,
    journals.strength === "weak" ? "weak leads" : null,
  ]
    .filter(Boolean)
    .join(" · ")
}

/**
 * A search of our journals for facts of one section, as one card from the
 * request to the end (Figma `591:817`, `592:939`). Nothing runs until Search, a
 * paid run; until then the facts, years and towns are chips the person changes on
 * the card. While it runs the card shows the latest lines and Stop; once it ends
 * it says what was searched, so "nothing" can be trusted, and each way on puts a
 * new request in the message box: it never searches by itself.
 */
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
  const [edited, setEdited] = useState<SearchChange>({})
  const [pressed, setPressed] = useState(false)
  const run = cards.search(offer.id)
  const outcome = cards.outcome(offer.id)
  // Once pressed, what the thread says was sent: the same after a reload.
  const change = (run && cards.changed?.(offer.id)) ?? changeFrom(offer, edited)
  const keys = change?.attributes ?? offer.attributes
  const years = change?.years ?? offer.years
  const towns = change?.places ?? offer.places
  const section = sectionById.get(offer.section_id)
  const code = section?.code ?? offer.section_id.slice(0, 8)
  const busy = cards.start === null
  const names = keys.map(nameOf)
  const words = change?.attributes
    ? `Search our sources for the ${names.join(", the ").toLocaleLowerCase()}`
    : title
  const changeTowns =
    towns.length > 0
      ? () => cards.draft(`Search by ${towns.join(", ")}`)
      : undefined
  const held = names.length === 1 ? heldIn(section, names[0]) : undefined
  const carries = offer.line_type
    ? `${offer.line_type.charAt(0).toUpperCase()}${offer.line_type.slice(1)} ${w.lines}`
    : null
  const base = {
    fact: factsTitle(names),
    verb: names.length === 1 ? ("is" as const) : ("are" as const),
    section: section ? sectionLabel(section) : code,
    code,
    value: held?.value == null ? null : valueWords(names[0], held.value),
    given: givenOf(offer, keys, carries),
    givenLine: [
      yearsWords(years),
      towns.length > 0 ? plural(towns.length, "town") : null,
    ]
      .filter(Boolean)
      .join(" · "),
  }

  if (outcome?.state === "declined" && !run)
    return (
      <DoneLine
        icon="map"
        sentence={`Not searched · ${lookingFor(title) ?? base.fact}. Ask again when you want it.`}
      />
    )

  if (run?.state === "searching" || (pressed && !run)) {
    const steps = run?.state === "searching" ? run.steps : []
    return (
      <SearchCard
        {...base}
        state="searching"
        status="Searching"
        place={{
          state: "running",
          note: countsWords(
            run?.state === "searching" ? run.journals : undefined
          ),
          lines: steps.length > 0 ? [...steps] : ["Starting the search"],
        }}
        note="Stop ends it. Nothing is written until you accept what it finds."
        onStop={cards.stop}
      />
    )
  }

  if (run?.state === "done") {
    const found = run.statements.filter((s) => s.kind === "finding").length
    const missing = run.statements.flatMap((s) =>
      s.kind === "searched" && s.attribute ? [nameOf(s.attribute)] : []
    )
    const lines = didLines(run.statements)
    const journals = run.statements.find((s) => s.journals)
    return (
      <SearchCard
        {...base}
        state={found > 0 ? "done" : "nothing"}
        status={found > 0 ? passages(found) : "Nothing found"}
        place={{
          state: "done",
          note: countsWords(journals?.journals ?? undefined),
          lines,
          pages: journals?.journals?.pages,
          queries: journals?.journals?.queries,
        }}
        allSteps={lines.length > 3 ? lines.length : undefined}
        summary={
          found > 0
            ? [
                `${passages(found)} found, below.`,
                missing.length > 0 ? `Not found: ${missing.join(", ")}.` : null,
              ]
                .filter(Boolean)
                .join(" ")
            : (journals?.text ?? "Nothing found for these years and towns.")
        }
        onSearchAgain={() => cards.draft(`${words} again`)}
        ways={
          found > 0
            ? undefined
            : ["Widen the years", ...(changeTowns ? ["Change towns"] : [])]
        }
        onWay={(way) =>
          way === "Change towns"
            ? changeTowns?.()
            : cards.draft(`${words}, over more years`)
        }
      />
    )
  }

  if (run) {
    const stopped = run.state === "stopped"
    return (
      <SearchCard
        {...base}
        state={stopped ? "stopped" : "failed"}
        status={
          stopped ? "Stopped" : run.state === "failed" ? "Failed" : "Not run"
        }
        place={{ note: stopped ? countsWords(run.journals) : "" }}
        summary={
          stopped
            ? "Stopped. Nothing was found and nothing was written."
            : run.state === "failed"
              ? run.text
              : `Not run. ${run.text}`
        }
        note="Nothing was written."
        ways={[stopped ? "Search again" : "Try again"]}
        onWay={() => cards.draft(`${words} again`)}
      />
    )
  }

  const factFor = (key: string): SearchFact => {
    const label = nameOf(key)
    return { key, label, held: heldIn(section, label)?.value != null }
  }
  const more = (offer.searchable ?? offer.attributes)
    .filter((key) => !keys.includes(key))
    .map(factFor)
    .toSorted((a, b) => Number(a.held) - Number(b.held))
  const edit = (next: SearchChange) => setEdited((now) => ({ ...now, ...next }))
  const blocked =
    keys.length === 0
      ? "Add a fact to search"
      : canSearchWith(offer, towns)
        ? null
        : "Add a town to search"
  return (
    <SearchCard
      {...base}
      state="request"
      status="Waits for you"
      terms={
        <SearchTerms
          facts={keys.map(factFor)}
          moreFacts={more}
          factsNote={{ text: factsNote(offer, keys) }}
          onFacts={(attributes) => edit({ attributes })}
          years={years}
          yearsWords={yearsWords(years)}
          yearsNote={{
            ...yearsRowNote(offer, change?.years),
            onBack: () => edit({ years: offer.years }),
          }}
          onYears={(next) => edit({ years: next })}
          towns={towns}
          townsNote={{
            ...townsRowNote(offer, change?.places),
            onBack: () => edit({ places: offer.places }),
          }}
          onTowns={(places) => edit({ places })}
        />
      }
      place={{
        cost: "Paid",
        note:
          offer.pages === 1
            ? "Reads the page that fits best."
            : `Reads up to ${offer.pages} of the pages that name it or its towns.`,
      }}
      note={blocked ?? "Nothing runs until you press Search"}
      searchDisabled={blocked !== null || busy}
      notNowDisabled={busy}
      onSearch={() => {
        setPressed(true)
        // Not taken (the Agent was busy after all): back to waiting.
        const taken = change
          ? cards.start?.(offer.id, change)
          : cards.start?.(offer.id)
        if (taken instanceof Promise)
          void taken.then((ok) => {
            if (!ok) setPressed(false)
          })
      }}
      onNotNow={() => void cards.report?.(offer.id, "declined")}
    />
  )
}
