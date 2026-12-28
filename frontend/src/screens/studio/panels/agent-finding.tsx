import { createContext, use, useState } from "react"

import { DoneAction, DoneLine, DoneMark } from "@/components/done-line"
import { QuotedWords } from "@/components/quoted-words"
import { StepDetails } from "@/components/step-details"
import { WaitingRow } from "@/components/waiting-row"
import { ATTRIBUTE_LABEL, type AgentFinding } from "@/data/agent/answer"
import { sectionLabel } from "@/data/derive"
import { factLabel } from "@/data/fact-catalogue"

import { useStudioData } from "../studio-data"
import { AgentCards } from "./agent-cards"

/** What became of a Propose, by finding handle, read from the later turns. */
export type ProposeOutcome =
  | { state: "pending" }
  | { state: "proposed"; text: string }
  | { state: "refused"; text: string }

export const ProposeOutcomes = createContext<
  ReadonlyMap<string, ProposeOutcome>
>(new Map())

/**
 * The pipeline a section is confirmed part of, by name, or null. An owner
 * belongs to the pipeline, so a finding of one is offered for it there.
 */
export const PipelineOfSection = createContext<
  (sectionId: string) => { id: string; name: string } | null
>(() => null)

/** The facts a section reads from its pipeline, so a source for one goes there. */
export const ON_PIPELINE = new Set(["owner", "operator"])

export const IN_STORE_WORDS = {
  accepted: "Already accepted",
  candidate: "Already proposed",
  rejected: "Already rejected",
} as const

/**
 * Where it was found: the document, its date when the title does not already
 * carry it, the printed page when known, then the source it is held by.
 */
function reference(f: AgentFinding): string {
  return `${pageName(f)} · ${f.source}`
}

/** The page by its document, its date and its printed number. */
export function pageName(f: AgentFinding): string {
  const dated = f.date && !f.title.includes(f.date) ? `, ${f.date}` : ""
  const page = f.page ? `, p. ${f.page}` : ""
  return `${f.title}${dated}${page}`
}

/** "0.85, 4 of 5 checks": the number is a count of checks, never a chance. */
function confidenceWords(f: AgentFinding): string {
  const passed = f.checks.filter((c) => c.passed).length
  const score = f.confidence.toFixed(2)
  return f.checks.length === 0
    ? score
    : `${score}, ${passed} of ${f.checks.length} checks`
}

/** The card's title: what was found, as a fact would read. */
function titleOf(f: AgentFinding): string {
  if (f.attribute === "built") return `Built: ${f.date_words}`
  return `${ATTRIBUTE_LABEL[f.attribute] ?? factLabel(f.attribute)}: ${f.value}`
}

/**
 * A title, then a sentence about it: one full stop between them, also after a
 * name that ends in its own ("Alder Gas Co."), and the sentence capitalised.
 */
function then(title: string, sentence?: string | null): string {
  if (!sentence) return title
  const stop = title.endsWith(".") ? "" : "."
  return `${title}${stop} ${sentence.charAt(0).toLocaleUpperCase()}${sentence.slice(1)}`
}

/*
 * What cite found in a source, as one waiting row (redesign Figma, Agent
 * actions board 2: WaitingRow, saving, then a done line "Proposed"; its
 * words in QuotedWords): the value as the title, the page's
 * own words, the source, how sure it is and why, and where it would go. A
 * lead scored below what a finding needs: it is shown with its link and is
 * never proposed. Propose writes a candidate claim, never an accepted one; the card then
 * points to the inbox, where a person decides it. An owner goes to the
 * section's pipeline unless the person says this section only. Decline
 * writes nothing and is kept in the thread (its state is still called
 * dismissed, as older threads hold it).
 */
export function AgentFindingCard({
  finding,
  onPropose,
}: {
  finding: AgentFinding
  /** Sends the Propose action; absent while the Agent is busy or offline. */
  onPropose?: (handle: string, target?: string) => void
}) {
  const outcome = use(ProposeOutcomes).get(finding.handle)
  const cards = use(AgentCards)
  const { sectionById } = useStudioData()
  const pipelineOf = use(PipelineOfSection)
  const pipeline = ON_PIPELINE.has(finding.attribute)
    ? pipelineOf(finding.section_id)
    : null
  const [sectionOnly, setSectionOnly] = useState(false)
  const toPipeline = pipeline !== null && !sectionOnly
  const dismissed = cards.outcome(finding.handle)?.state === "dismissed"
  const section = sectionById.get(finding.section_id)
  const doubt = finding.flags.map((f) => f.reason).join(" ")
  const title = titleOf(finding)

  const busy = !onPropose || cards.report === null
  const passed = finding.checks.filter((c) => c.passed)
  const missing = finding.checks.filter((c) => !c.passed)
  const openPage = (
    <a
      href={finding.url}
      target="_blank"
      rel="noreferrer"
      className="rounded-sm type-label text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
    >
      Open page<span className="sr-only"> (opens in a new tab)</span>
    </a>
  )
  const quoted = (
    <div className="flex flex-col gap-1">
      <QuotedWords
        quote={finding.quote}
        source={`${reference(finding)} · how sure ${confidenceWords(finding)}`}
      />
      <StepDetails
        rows={[
          ...(toPipeline ? [{ label: "Goes to", value: pipeline.name }] : []),
          ...(passed.length > 0
            ? [
                {
                  label: "Passed",
                  value: `${passed.length} of ${finding.checks.length} checks`,
                  note: `${passed.map((c) => c.label).join(". ")}.`,
                },
              ]
            : []),
          ...(missing.length > 0
            ? [
                {
                  label: "Missing",
                  value: `${missing.length} of ${finding.checks.length} checks`,
                  note: `${missing.map((c) => c.label).join(". ")}.`,
                },
              ]
            : []),
          ...(doubt ? [{ label: "In doubt", value: "Yes", note: doubt }] : []),
          ...(finding.places_matched.length > 0
            ? [
                {
                  label: "Matched",
                  value: finding.places_matched
                    .map((p) =>
                      finding.places_given.includes(p)
                        ? `${p} (you gave it)`
                        : p
                    )
                    .join(", "),
                },
              ]
            : []),
        ]}
      />
    </div>
  )

  if (dismissed)
    return (
      <DoneLine
        sentence={`Declined · ${then(title, "Nothing was written.")}`}
        details={quoted}
      />
    )
  if (outcome?.state === "proposed")
    return (
      <DoneLine
        sentence={`${title} · ${finding.title}`}
        details={quoted}
        word={<DoneMark tone="proposed">Proposed</DoneMark>}
      >
        <div className="pl-6">{openPage}</div>
      </DoneLine>
    )
  const closedLine = finding.in_store
    ? `${IN_STORE_WORDS[finding.in_store]} · ${title}`
    : outcome?.state === "refused"
      ? `Not proposed · ${then(title, outcome.text)}`
      : !finding.proposable
        ? finding.lead
          ? `Lead, not saved · ${then(title, finding.not_proposable)}`
          : `Not offered to propose · ${then(title, finding.not_proposable)}`
        : null
  if (closedLine !== null)
    return (
      <DoneLine
        sentence={closedLine}
        details={quoted}
        word={
          !finding.proposable && !finding.in_store && cards.report ? (
            <DoneAction
              onClick={() => void cards.report?.(finding.handle, "dismissed")}
            >
              Decline
            </DoneAction>
          ) : undefined
        }
      >
        <div className="pl-6">{openPage}</div>
      </DoneLine>
    )

  return (
    <WaitingRow
      label={`Finding ${finding.handle}: ${title}`}
      title={title}
      detail={[
        section ? sectionLabel(section) : null,
        `how sure ${finding.confidence.toFixed(2)}`,
      ]
        .filter(Boolean)
        .join(" · ")}
      state={outcome?.state === "pending" ? "saving" : "waiting"}
      saving="Proposing"
      action="Propose"
      actionDisabled={busy}
      onAction={() =>
        onPropose?.(finding.handle, toPipeline ? pipeline.id : undefined)
      }
      refuse="Decline"
      onRefuse={() => void cards.report?.(finding.handle, "dismissed")}
      refuseDisabled={busy}
    >
      <div className="-ml-3 flex flex-col gap-1">
        {quoted}
        <div className="flex gap-3 pl-6">
          {openPage}
          {pipeline && outcome?.state !== "pending" && (
            <DoneAction onClick={() => setSectionOnly((v) => !v)}>
              {sectionOnly ? `To ${pipeline.name}` : "This section only"}
            </DoneAction>
          )}
        </div>
      </div>
    </WaitingRow>
  )
}
