import { useRef, useState, type ReactElement } from "react"
import { toast } from "sonner"

import {
  DecisionCard,
  DecisionCardActions,
  DecisionCardHead,
  DecisionCardOutcome,
  DecisionCardRow,
  DecisionCardRows,
} from "@/components/decision-card"
import { FoundSet } from "@/components/found-set"
import { Icon } from "@/components/icons/icon"
import { StatusLabel } from "@/components/status-label"
import { Button } from "@/components/ui/button"
import type { Change, PipelineDecision, ProposalAt } from "@/data/changes"
import { pipelineLabel, sectionLabel } from "@/data/derive"
import { citationLine, yearOf } from "@/data/evidence"
import type { Proposal, ProposedEnd, Section } from "@/data/schema"
import { actionKey, WriteError, messageWords } from "@/data/store/write"

import { useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import { useWords } from "../words-context"

/*
 * One thing waiting in the Agent's inbox, and the buttons that decide it: the
 * chat's card (Figma section 28), so a proposal reads the same wherever it is
 * decided (section 36, board C `663:30129`). The list, its count and its paging are in agent-inbox.tsx.
 */

export type Item =
  | { kind: "pipeline"; key: string; decision: PipelineDecision }
  | { kind: "end"; key: string; section: Section; end: ProposedEnd }
  | {
      kind: "claim"
      key: string
      at: ProposalAt
      name: string
      now: string | null
      proposal: Proposal
    }

/** Whose it is and how sure: "Proposed by the stitch tool, how sure 0.92. You decide." */
function proposedBy(tool: string | undefined, score: number | null): string {
  const who = tool ? `Proposed by the ${tool} tool` : "Proposed"
  return score !== null && score > 0
    ? `${who}, how sure ${score.toFixed(2)}. You decide.`
    : `${who}. You decide.`
}

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`

/**
 * One proposal: a Card when it can be decided here (Figma section 36, board C
 * `663:30129`), a Line when it can only be looked at (a cut, which nothing
 * decides yet).
 */
export function InboxItem({ item }: { item: Item }): ReactElement {
  switch (item.kind) {
    case "pipeline":
      return <PipelineCard decision={item.decision} />
    case "end":
      return item.end.kind === "end" ? (
        <EndCard section={item.section} end={item.end} />
      ) : (
        <CutLine section={item.section} end={item.end} />
      )
    case "claim":
      return <ClaimCard item={item} />
  }
}

function PipelineCard({ decision }: { decision: PipelineDecision }) {
  const w = useWords()
  const n = decision.proposed.length
  const confirms = decision.confirms.length
  const tool = decision.proposed.find((p) => p.proposer)?.proposer
  const title = `Make one ${w.line} of ${plural(n, "section", "sections")}`
  const placed = decision.placed.length
  return (
    <DecisionCard by="agent" label={title}>
      <DecisionCardHead
        by="agent"
        title={title}
        who={proposedBy(
          tool,
          Math.max(...decision.proposed.map((p) => p.score))
        )}
      />
      <DecisionCardRows>
        <DecisionCardRow label="Sections" code>
          {decision.proposed.map((p) => sectionLabel(p.section)).join(", ")}
        </DecisionCardRow>
        <DecisionCardRow label={w.Line} code>
          {`Not in a ${w.line} → ${pipelineLabel(decision.pipeline)}`}
        </DecisionCardRow>
        {placed > 0 && (
          <DecisionCardRow label="Note">
            {`${plural(placed, "section is", "sections are")} already in another ${w.line} and ${placed === 1 ? "stays" : "stay"} there.`}
          </DecisionCardRow>
        )}
      </DecisionCardRows>
      <Decide
        confirm={
          confirms === 0
            ? null
            : {
                label:
                  confirms === n ? `Confirm all ${n}` : `Confirm ${confirms}`,
                change: {
                  kind: "decide-pipeline",
                  pipelineId: decision.pipeline.id,
                  verdict: "confirm",
                },
              }
        }
        reject={{
          label: "Reject all",
          change: {
            kind: "decide-pipeline",
            pipelineId: decision.pipeline.id,
            verdict: "reject",
          },
        }}
      />
    </DecisionCard>
  )
}

/** The editions that last show the line and leave it out, where both are known. */
function endYears(end: ProposedEnd): { shown: number; gone: number } | null {
  const year = (role: "map_shows" | "map_omits") =>
    yearOf(end.citations.find((c) => c.role === role)?.asOf)
  const shown = year("map_shows")
  const gone = year("map_omits")
  return shown !== null && gone !== null ? { shown, gone } : null
}

function EndCard({ section, end }: { section: Section; end: ProposedEnd }) {
  const years = endYears(end)
  const name = sectionLabel(section)
  const title = years ? `Last seen of ${name}: ${years.shown}` : `${name} ends`
  return (
    <DecisionCard by="agent" label={title}>
      <DecisionCardHead
        by="agent"
        title={title}
        who={proposedBy(end.proposer, end.score)}
      />
      <DecisionCardRows>
        <DecisionCardRow label="Last seen">
          <span className="flex flex-wrap items-center gap-1">
            <StatusLabel status="unknown" />
            <span aria-hidden="true">→</span>
            <span className="sr-only">proposed:</span>
            <span className="type-ui-mono-xs">
              {years ? `${years.shown}, not on ${years.gone}` : "Ends"}
            </span>
          </span>
        </DecisionCardRow>
        <DecisionCardRow label="Why">
          {years
            ? `A line traced as gone between the ${years.shown} and ${years.gone} editions runs along this whole section.`
            : "A line traced as gone runs along this whole section."}
        </DecisionCardRow>
      </DecisionCardRows>
      <Decide
        confirm={{
          label: "Confirm",
          change: {
            kind: "decide-end",
            sectionId: section.id,
            endId: end.id,
            verdict: "confirm",
          },
        }}
        reject={{
          label: "Reject",
          change: {
            kind: "decide-end",
            sectionId: section.id,
            endId: end.id,
            verdict: "reject",
          },
        }}
      />
    </DecisionCard>
  )
}

/** A cut is shown and looked at; it is decided in Same section, not here. */
function CutLine({ section, end }: { section: Section; end: ProposedEnd }) {
  const select = useStudio((s) => s.select)
  const years = endYears(end)
  const who = end.proposer ? `the ${end.proposer} tool` : "a tool"
  const why = years
    ? `A line traced as gone between the ${years.shown} and ${years.gone} editions runs along part of it.`
    : "A line traced as gone runs along part of it."
  return (
    <FoundSet
      line={`Cut ${sectionLabel(section)}: proposed by ${who}, how sure ${end.score.toFixed(2)}.`}
      note={`${why} It is decided in Same section, not here.`}
      actions={[{ label: "Show on map", onPress: () => select([section.id]) }]}
    />
  )
}

function ClaimCard({ item }: { item: Extract<Item, { kind: "claim" }> }) {
  const title = `${item.at.attribute} of ${item.name}: ${item.proposal.value}`
  return (
    <DecisionCard by="agent" label={title}>
      <DecisionCardHead
        by="agent"
        title={title}
        who={proposedBy(undefined, null)}
      />
      <DecisionCardRows>
        <DecisionCardRow label={item.at.attribute}>
          <span className="flex flex-wrap items-center gap-1">
            {item.now === null ? (
              <StatusLabel status="unknown" />
            ) : (
              <span className="type-ui-mono-xs">{item.now}</span>
            )}
            <span aria-hidden="true">→</span>
            <span className="sr-only">proposed:</span>
            <span className="type-ui-mono-xs">{item.proposal.value}</span>
          </span>
        </DecisionCardRow>
        <DecisionCardRow label="Source">
          {citationLine(item.proposal.citation)}
        </DecisionCardRow>
      </DecisionCardRows>
      <Decide
        confirm={{
          label: "Confirm",
          change: { kind: "decide-claim", at: item.at, verdict: "confirm" },
        }}
        reject={{
          label: "Reject",
          change: { kind: "decide-claim", at: item.at, verdict: "reject" },
        }}
      />
    </DecisionCard>
  )
}

/**
 * Sends one decision to store: one key for its retries, never two sends at
 * once. Nothing shows as done until store says so: the card goes with the new
 * data, and a decision someone else made since is read again and said in a
 * toast. Any other failure comes back as `error`, and the buttons work again.
 */
function useDecision() {
  const w = useWords()
  const { change, reload } = useStudioData()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const key = useRef(actionKey())
  // State disables the buttons on the next render; a second press in the
  // same moment must not send a second decision.
  const sending = useRef(false)
  const send = async (c: Change) => {
    if (sending.current) return
    sending.current = true
    setBusy(true)
    setError(null)
    const done = () => {
      sending.current = false
      setBusy(false)
    }
    try {
      // Shown again: the card goes with the new data. Not shown again: the
      // screen says so, and the buttons come back.
      if (!(await change(c, key.current))) done()
    } catch (e) {
      if (e instanceof WriteError && e.kind === "decided") {
        // Someone else decided it since this list was read: read it again,
        // so it is gone here too, and say why.
        toast(e.message)
        await reload()
        done()
        return
      }
      setError(
        e instanceof WriteError
          ? messageWords(e, w)
          : e instanceof Error
            ? e.message
            : String(e)
      )
      done()
    }
  }
  return { busy, error, send }
}

/**
 * A card's two buttons. A failure is the card's failed outcome, with why;
 * the buttons stay, so it can be pressed again.
 */
function Decide({
  confirm,
  reject,
}: {
  confirm: { label: string; change: Change } | null
  reject: { label: string; change: Change }
}) {
  const { busy, error, send } = useDecision()
  return (
    <>
      {error && (
        <DecisionCardOutcome
          tone="failed"
          title="Couldn't save. Nothing was changed."
        >
          {error}
        </DecisionCardOutcome>
      )}
      <DecisionCardActions>
        {confirm && (
          <Button
            size="sm"
            disabled={busy}
            onClick={() => void send(confirm.change)}
          >
            <Icon name="check" data-icon="inline-start" />
            {confirm.label}
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          disabled={busy}
          onClick={() => void send(reject.change)}
        >
          {reject.label}
        </Button>
      </DecisionCardActions>
    </>
  )
}
