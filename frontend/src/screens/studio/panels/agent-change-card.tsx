import { use, useState } from "react"

import { DoneAction, DoneLine, DoneMark } from "@/components/done-line"
import { WaitingRow } from "@/components/waiting-row"
import type { ChangeOffer } from "@/data/agent/answer"
import {
  byYou,
  doneWords,
  labelOf,
  staleness,
  writeFor,
} from "@/data/agent/change-offer"
import { pipelineLabel, sectionLabel } from "@/data/derive"
import type { OutcomeState } from "@/data/question"
import { reasonWords, WriteError } from "@/data/store/write"

import { useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import { AgentCards, CardQuestion } from "./agent-cards"
import { useSaveSectionEdits } from "./section-edits"
import { useWords } from "../words-context"

/*
 * A change the person asked for in words, as one waiting row (redesign
 * Figma, Agent actions board 4: WaitingRow, its saving and out of date
 * states, then a done line "Saved"). Approve makes it as the person, through the same writes
 * as the menu and the modals, with the offer's id as the action's key, so a
 * second press or a second tab writes once. Before writing, Studio reads the
 * network again and checks the card is still true; if not, it is out of date
 * and nothing is sent. What came of it goes back to the thread, so the card
 * reads the same for everyone and after a reload.
 */

/** How many sections a row names before it counts the rest. */
const NAMED = 8

/** The card's state: what the thread recorded, or this browser's press. */
type Shown =
  | { state: "waiting" }
  | { state: "saving" }
  | { state: OutcomeState; detail?: string }

const OUTCOME: Record<OutcomeState, { title: string }> = {
  done: { title: "Done" },
  declined: { title: "Declined" },
  dismissed: { title: "Declined" },
  failed: { title: "Couldn't save. Nothing was changed." },
  out_of_date: { title: "Out of date. Nothing was changed." },
  // Only a change to the view is undone; a row never is.
  undone: { title: "Undone" },
}

export function AgentChangeCard({
  title,
  offer,
}: {
  /** The Agent's words for the change: "Add 4 sections to Tolland lateral". */
  title: string
  offer: ChangeOffer
}) {
  const w = useWords()
  const { network, sectionById, change, readAgain } = useStudioData()
  const saveEdits = useSaveSectionEdits()
  const select = useStudio((s) => s.select)
  const cards = use(AgentCards)
  const question = use(CardQuestion)
  const [local, setLocal] = useState<Shown>({ state: "waiting" })
  // A press made here is newer than the thread's record until it catches up;
  // otherwise the thread says, the same for everyone and after a reload.
  const recorded = cards.outcome(offer.id)
  const shown: Shown = local.state !== "waiting" ? local : (recorded ?? local)
  const detail = "detail" in shown ? shown.detail : undefined
  const isEdit = offer.kind === "edit"
  // What came of it, once it is no longer waiting or saving.
  const outcome =
    shown.state === "waiting" || shown.state === "saving"
      ? null
      : OUTCOME[shown.state]

  const report = async (state: OutcomeState, detail?: string) => {
    setLocal({ state, ...(detail ? { detail } : {}) })
    await cards.report?.(offer.id, state, detail)
  }

  const approve = async () => {
    setLocal({ state: "saving" })
    // Read again, and check the card against what was read (D3): never
    // against what was on screen, which may be older than what is true now.
    const fresh = await readAgain()
    if (fresh === null)
      return report(
        "failed",
        "Studio could not read the data again, so nothing was written."
      )
    const why = staleness(offer, fresh)
    if (why) return report("out_of_date", why)
    try {
      const write = writeFor(offer)
      if (write.kind === "change") await change(write.change, offer.id, fresh)
      else await saveEdits(write.sectionIds, write.edits, "", offer.id)
      await report("done", `${doneWords(offer, fresh)} ${byYou(new Date())}`)
    } catch (error) {
      const reason =
        error instanceof WriteError
          ? reasonWords(error.kind, w)
          : error instanceof Error
            ? error.message
            : ""
      await report("failed", reason)
    }
  }

  const sections = offer.section_ids.map((id) => {
    const section = sectionById.get(id)
    return section ? sectionLabel(section) : id.slice(0, 8)
  })
  const named =
    sections.length > NAMED
      ? `${sections.slice(0, NAMED).join(", ")} +${sections.length - NAMED} more`
      : sections.join(", ")
  const pipeline = network.pipelines.find((p) => p.id === offer.pipeline_id)
  const pipelineWords = pipeline
    ? pipeline.name
      ? `${pipeline.name} · ${pipeline.code}`
      : pipelineLabel(pipeline)
    : null
  const busy = cards.report === null
  const detailLine = [
    sections.length > 0 ? named : null,
    pipelineWords,
    offer.kind === "make" ? `Name: ${offer.name ?? "none yet"}` : null,
    offer.kind === "rename" ? `Name: ${offer.name}` : null,
    isEdit
      ? `${labelOf(offer.attribute)}: ${offer.value} · Entered by hand`
      : null,
    offer.note,
  ]
    .filter(Boolean)
    .join(" · ")

  if (shown.state === "done")
    return (
      <DoneLine
        sentence={detail ?? title}
        word={<DoneMark tone="saved">Saved</DoneMark>}
      >
        {offer.section_ids.length > 0 && (
          <div className="pl-6">
            <DoneAction onClick={() => select(offer.section_ids)}>
              Show on map
            </DoneAction>
          </div>
        )}
      </DoneLine>
    )
  if (
    outcome !== null &&
    shown.state !== "failed" &&
    shown.state !== "out_of_date"
  )
    return (
      <DoneLine
        sentence={`${outcome.title} · ${title}. ${detail ?? "Nothing was changed."}`}
      />
    )
  return (
    <WaitingRow
      title={title}
      detail={
        shown.state === "out_of_date" ? (detail ?? outcome?.title) : detailLine
      }
      state={
        shown.state === "saving"
          ? "saving"
          : shown.state === "out_of_date"
            ? "out-of-date"
            : shown.state === "failed"
              ? "failed"
              : "waiting"
      }
      reason={
        shown.state === "failed"
          ? [OUTCOME.failed.title, detail].filter(Boolean).join(" ")
          : undefined
      }
      action="Approve"
      onAction={() => void approve()}
      actionDisabled={busy}
      refuse="Decline"
      onRefuse={() => void report("declined")}
      refuseDisabled={busy}
      saving={isEdit ? "Saving" : "Approving"}
      onLookAgain={
        question && cards.ask ? () => cards.ask?.(question) : undefined
      }
    />
  )
}
