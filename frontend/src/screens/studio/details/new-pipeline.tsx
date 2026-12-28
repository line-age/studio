import { useState } from "react"

import { formatCount, pipelineLabel, type ListedSection } from "@/data/derive"
import { ruleFor } from "@/data/edit-rules"
import { valueWords } from "@/data/evidence"
import { factLabel, lineFacts } from "@/data/fact-catalogue"
import { formatLength } from "@/data/length-unit"
import type { NetworkWords } from "@/data/network-words"
import type { Pipeline } from "@/data/schema"
import { actionKey, messageWords, WriteError } from "@/data/store/write"
import { pipelineTypedError } from "@/data/store/write-edits"

import { useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import { useLengthUnit } from "../units/length-unit-store"
import { toastSaved } from "../use-save-change"
import { useWords } from "../words-context"
import { factEditKind, usedValues } from "./fact-edit-kind"
import { NewPipelineDialog, type NewPipelineField } from "./new-pipeline-dialog"
import { sectionsWords, totalKm } from "./reading-head"

const NAME = "Name"

/** "3 are in Tolland now. They move."; null when every section is in none. */
export function movesWords(
  sections: readonly Pick<ListedSection, "pipelineId">[],
  pipelines: readonly Pipeline[],
  w: NetworkWords
): string | null {
  const placed = sections.filter((s) => s.pipelineId !== null)
  if (placed.length === 0) return null
  const ids = new Set(placed.map((s) => s.pipelineId))
  const only = pipelines.find((p) => ids.size === 1 && ids.has(p.id))
  const where = only
    ? pipelineLabel(only)
    : `${formatCount(ids.size)} ${ids.size === 1 ? w.line : w.lines}`
  return placed.length === 1
    ? `1 is in ${where} now. It moves.`
    : `${formatCount(placed.length)} are in ${where} now. They move.`
}

/**
 * A new pipeline made of several sections: asks for the facts the rules
 * file lets a pipeline hold, makes it with them in one change, then opens it
 * in Details with Undo.
 */
export function NewPipeline({
  sections,
  name,
  onClose,
}: {
  sections: readonly ListedSection[]
  /** The name typed in the picker, or empty. */
  name: string
  onClose: () => void
}) {
  const w = useWords()
  const unit = useLengthUnit()
  const { network, undoable } = useStudioData()
  const setClicked = useStudio((s) => s.setClicked)
  const [key] = useState(actionKey)
  const count = sectionsWords(sections.length)
  const fields = lineFacts(w.key).map((fact): NewPipelineField => {
    const label = factLabel(fact)
    const words = ruleFor(fact)?.enum_values
    if (words)
      return {
        label,
        words: words.map((value) => ({
          value,
          label: valueWords(label, value),
        })),
      }
    const kind = factEditKind(label, usedValues(network, label))
    return label !== NAME && kind.type === "name"
      ? { label, used: kind.suggestions }
      : { label }
  })
  return (
    <NewPipelineDialog
      open
      line={w.line}
      from={`${count} · ${formatLength(totalKm(sections), unit)}`}
      moves={movesWords(sections, network.pipelines, w)}
      fields={fields}
      initial={{ [NAME]: name }}
      errorOf={pipelineTypedError}
      onClose={onClose}
      onCreate={async (facts) => {
        const result = await undoable(
          {
            kind: "place",
            sectionIds: sections.map((s) => s.id),
            target: { kind: "new", facts },
          },
          key
        ).catch((error: unknown) => {
          throw error instanceof WriteError
            ? new Error(messageWords(error, w))
            : error
        })
        const named = facts.find((f) => f.attribute === NAME)?.value
        toastSaved(
          named
            ? `Made the ${w.line} ${named} of ${count}.`
            : `Made a ${w.line} of ${count}.`,
          async () => {
            await result.undo()
            const { clicked } = useStudio.getState()
            if (clicked?.id === result.made.pipelineId)
              setClicked({ kind: "selection" })
          },
          w
        )
        onClose()
        if (result.made.pipelineId)
          setClicked({ kind: "pipeline", id: result.made.pipelineId })
      }}
    />
  )
}
