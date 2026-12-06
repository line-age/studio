import { useRef, useState } from "react"
import { toast } from "sonner"

import { ProposalCard } from "@/components/proposal-card"
import { Button } from "@/components/ui/button"
import type { Change, PipelineDecision, ProposalAt } from "@/data/changes"
import { pipelineLabel, sectionLabel } from "@/data/derive"
import { citationLine, proposedEndWords } from "@/data/evidence"
import type { Proposal, ProposedEnd, Section } from "@/data/schema"
import { actionKey, WriteError, messageWords } from "@/data/store/write"

import { useStudioData } from "../studio-data"
import { useWords } from "../words-context"

/*
 * One thing waiting in the Agent's inbox (Figma `216:9658`), and the buttons
 * that decide it. The list, its count and its paging are in agent-inbox.tsx.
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

export function InboxItem({ item }: { item: Item }) {
  const w = useWords()
  switch (item.kind) {
    case "pipeline": {
      const { decision } = item
      const n = decision.proposed.length
      const confirms = decision.confirms.length
      const by = decision.proposed.find((p) => p.proposer)?.proposer
      const scores = decision.proposed.map((p) => p.score)
      const detail = [
        decision.placed.length > 0
          ? `Confirms ${confirms} ${confirms === 1 ? "section" : "sections"}. ${decision.placed.length} ${decision.placed.length === 1 ? "is" : "are"} already in another ${w.line} and ${decision.placed.length === 1 ? "stays" : "stay"} there.`
          : `${n} ${n === 1 ? "section" : "sections"}.`,
        scores.some((s) => s > 0)
          ? `Best score ${Math.max(...scores).toFixed(2)}.`
          : "",
      ]
        .filter(Boolean)
        .join(" ")
      return (
        <>
          <p className="type-ui-sm">
            {n} {n === 1 ? "section" : "sections"} could be one {w.line}.
          </p>
          <ProposalCard
            now={`Not in a ${w.line}`}
            proposed={pipelineLabel(decision.pipeline)}
            evidence={detail}
            by={by ? `the ${by} tool` : undefined}
          >
            <Decide
              confirm={
                confirms === 0
                  ? null
                  : {
                      label:
                        confirms === n
                          ? `Confirm all ${n}`
                          : `Confirm ${confirms}`,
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
          </ProposalCard>
        </>
      )
    }
    case "end": {
      const { section, end } = item
      return (
        <>
          <p className="type-ui-sm">
            {sectionLabel(section)}:{" "}
            {end.kind === "end"
              ? "a later map no longer shows it."
              : "a later map no longer shows part of it."}
          </p>
          <ProposalCard
            now={null}
            proposed={end.kind === "end" ? "Ends" : "Cut in two"}
            evidence={proposedEndWords(end)}
            by={end.proposer ? `the ${end.proposer} tool` : undefined}
          >
            {end.kind === "end" ? (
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
            ) : (
              <p className="type-ui-xs text-muted-foreground">
                A cut cannot be decided here yet.
              </p>
            )}
          </ProposalCard>
        </>
      )
    }
    case "claim":
      return (
        <>
          <p className="type-ui-sm">
            {item.at.attribute} of {item.name}
          </p>
          <ProposalCard
            now={item.now}
            proposed={item.proposal.value}
            evidence={citationLine(item.proposal.citation)}
          >
            <Decide
              confirm={{
                label: "Accept",
                change: {
                  kind: "decide-claim",
                  at: item.at,
                  verdict: "confirm",
                },
              }}
              reject={{
                label: "Reject",
                change: {
                  kind: "decide-claim",
                  at: item.at,
                  verdict: "reject",
                },
              }}
            />
          </ProposalCard>
        </>
      )
  }
}

/**
 * Sends one decision to store: one key for its retries, never two sends at
 * once. Nothing shows as done until store says so: the card goes with the new
 * data, and a decision someone else made since is read again and said in a
 * toast. Any other failure comes back as `error`, and the buttons work again.
 */
export function useDecision() {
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

/** The two buttons of a decision. */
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
      {confirm && (
        <Button
          size="sm"
          disabled={busy}
          onClick={() => void send(confirm.change)}
        >
          {confirm.label}
        </Button>
      )}
      <Button
        size="sm"
        variant="outline"
        disabled={busy}
        onClick={() => void send(reject.change)}
      >
        {reject.label}
      </Button>
      {error && (
        <p role="alert" className="basis-full type-ui-xs text-destructive">
          {error}
        </p>
      )}
    </>
  )
}
