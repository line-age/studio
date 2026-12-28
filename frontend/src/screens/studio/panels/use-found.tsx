import { use, useState } from "react"

import { Button } from "@/components/ui/button"
import type { AgentFinding, AgentStatement } from "@/data/agent/answer"
import { plural } from "@/data/derive"

import { FoundFacts, type FoundFact } from "../widgets/citation/found-facts"
import { AgentCards } from "./agent-cards"
import {
  IN_STORE_WORDS,
  ON_PIPELINE,
  PipelineOfSection,
  ProposeOutcomes,
  pageName,
} from "./agent-finding"
import { foundGroups, type FoundGroup } from "./found-by-search"

const sentence = (words: string) =>
  `${words.charAt(0).toLocaleUpperCase()}${words.slice(1)}`

/** Why a finding is only a lead: the reviewer's own words, else code's. */
function whyNot(f: AgentFinding): string {
  const doubt = f.flags.map((flag) => flag.reason).join(" ")
  const why = doubt || f.not_proposable
  return sentence(why ?? "not sure enough to save.")
}

/**
 * What a search found, for its card (Figma `693:7530`): its title's state, a line
 * per fact and the buttons. Accept saves each ticked fact, cited to its page, as
 * the person's own decision; a lead is shown with its reason and has no tick.
 */
export function useFound(statements: readonly AgentStatement[]) {
  const cards = use(AgentCards)
  const outcomes = use(ProposeOutcomes)
  const pipelineOf = use(PipelineOfSection)
  const groups = foundGroups(statements)
  const [picked, setPicked] = useState<ReadonlyMap<string, boolean>>(new Map())

  const targetOf = (f: AgentFinding) =>
    ON_PIPELINE.has(f.attribute) ? pipelineOf(f.section_id) : null
  const cameOf = ({ best, findings }: FoundGroup) => {
    if (!best)
      return findings.every(
        (f) => cards.outcome(f.handle)?.state === "dismissed"
      )
        ? "declined"
        : undefined
    const outcome = cards.outcome(best.handle)?.state
    if (outcome === "dismissed") return "declined"
    if (outcome === "done") return "accepted"
    const now = cards.accepting?.(best.handle)?.state
    return now === "failed" ? undefined : now
  }
  // Values that disagree on one fact: the surest is ticked, the person picks another.
  const surest = new Map<string, FoundGroup>()
  for (const group of groups) {
    const held = surest.get(group.attribute)
    if (
      group.best &&
      group.best.confidence >
        (held?.best?.confidence ?? Number.NEGATIVE_INFINITY)
    )
      surest.set(group.attribute, group)
  }
  const isTicked = (group: FoundGroup) =>
    picked.get(group.key) ?? surest.get(group.attribute) === group

  const facts: FoundFact[] = groups.map((group) => {
    const { best, findings } = group
    const state = cameOf(group)
    const held = findings.find((f) => f.in_store)?.in_store
    const failed = best && cards.accepting?.(best.handle)
    const refused = best && outcomes.get(best.handle)
    const target = best && targetOf(best)
    return {
      key: group.key,
      label: group.label,
      value: best || held ? group.value : `Lead: ${group.value}`,
      sources: findings.map((f) => ({
        name: pageName(f),
        quote: f.quote,
        url: f.url,
      })),
      ...(best && !state && { ticked: isTicked(group) }),
      ...(state && { state }),
      note:
        failed?.state === "failed"
          ? `Not saved. ${failed.text}`
          : refused?.state === "refused" && !state
            ? `Not saved. ${refused.text}`
            : best
              ? target
                ? `Goes to ${target.name}`
                : undefined
              : held
                ? IN_STORE_WORDS[held]
                : whyNot(findings[0]),
    }
  })

  const open = groups.filter((g) => g.best && !cameOf(g))
  const ticked = open.filter(isTicked)
  const undecided = groups.filter((g) => !cameOf(g))
  const saving = facts.some((f) => f.state === "saving")
  const sure = groups.some((g) => g.best || g.findings.some((f) => f.in_store))
  const count = groups.length
  const accepted = facts.filter((f) => f.state === "accepted").length

  if (count === 0) return { state: "nothing" as const, status: "Nothing found" }
  return {
    state: sure ? ("done" as const) : ("lead" as const),
    status:
      accepted > 0
        ? `${accepted} accepted`
        : sure
          ? plural(count, "result")
          : plural(count, "lead"),
    results: (
      <FoundFacts
        facts={facts}
        onTick={
          cards.accept && !saving
            ? (key, on) => setPicked((now) => new Map(now).set(key, on))
            : undefined
        }
      />
    ),
    actions:
      undecided.length > 0 && (open.length > 0 || cards.report) ? (
        <>
          <Button
            size="sm"
            variant="ghost"
            disabled={!cards.report || saving}
            onClick={() => {
              for (const group of undecided)
                for (const f of group.findings)
                  void cards.report?.(f.handle, "dismissed")
            }}
          >
            Decline
          </Button>
          {open.length > 0 && (
            <Button
              size="sm"
              disabled={!cards.accept || saving || ticked.length === 0}
              onClick={() =>
                cards.accept?.(
                  ticked.flatMap(({ best }) =>
                    best
                      ? [{ handle: best.handle, target: targetOf(best)?.id }]
                      : []
                  )
                )
              }
            >
              {ticked.length === 1
                ? `Accept ${ticked[0].label.toLocaleLowerCase()}`
                : ticked.length === 0
                  ? "Accept"
                  : `Accept ${ticked.length} facts`}
            </Button>
          )}
        </>
      ) : undefined,
  }
}
