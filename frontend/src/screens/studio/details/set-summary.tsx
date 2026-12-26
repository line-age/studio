import { useState } from "react"

import { Icon } from "@/components/icons/icon"
import { IconButton } from "@/components/icon-button"
import { AttributeRow } from "@/components/attribute-row"
import {
  editableAttributes,
  firstSeenEditionId,
  pipelineLabel,
  formatCount,
  lengthKm,
  unionBounds,
  yearsWords,
  geometryBounds,
  type ListedSection,
} from "@/data/derive"
import { valueWords } from "@/data/evidence"
import { sectionAttributes } from "@/data/fact-catalogue"
import { formatLength } from "@/data/length-unit"
import { actionKey } from "@/data/store/write"
import { typedError, writableOnStore } from "@/data/store/write-edits"

import { savedWords, useSaveSectionEdits } from "../panels/section-edits"
import { toastSaved } from "../use-save-change"
import { useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import { useLengthUnit } from "../units/length-unit-store"
import { useWords } from "../words-context"
import { FactEdit } from "./fact-edit"
import {
  factEditKind,
  notTypedWords,
  usedValues,
  valueParts,
} from "./fact-edit-kind"
import { GroupHead } from "./group-head"
import { PipelineFactRow } from "./pipeline-fact-row"
import { usePlace } from "./pipeline-pick"
import type { Reading } from "./reading"
import { sharedValues } from "./shared-values"
import { RowGlide } from "./row-glide"
import { placeWords, ReadingHead, sectionsWords } from "./reading-head"

/**
 * What a set of sections comes to, as rows (R14, R15): how many, how long,
 * then per attribute the values they have and how many have it Unknown.
 * Every number is worked out from the sections; none is a claim.
 */
export function SectionsSummary({
  title,
  sections,
  pipelines,
  attributes = true,
  figure,
}: {
  /** The group's heading: "Its sections", "Summary". */
  title: string
  sections: readonly ListedSection[]
  /** How many pipelines they are in, where the set may span several. */
  pipelines?: number
  /** False where the attributes stand in a group of their own. */
  attributes?: boolean
  /** Starts folded, saying how long they are, or how many and how long. */
  figure?: "both" | "length"
}) {
  const w = useWords()
  const unit = useLengthUnit()
  const { editionYears } = useStudioData()
  const km = sections.reduce((sum, s) => sum + lengthKm(s), 0)
  const years = sections.flatMap((s) => {
    const id = firstSeenEditionId(s, editionYears)
    const year = id ? editionYears.get(id) : undefined
    return year === undefined ? [] : [year]
  })
  const seen = yearsWords(years)
  return (
    <GroupHead
      title={title}
      folded={figure !== undefined}
      figure={
        figure === "length"
          ? formatLength(km, unit)
          : figure &&
            `${formatCount(sections.length)} · ${formatLength(km, unit)}`
      }
    >
      <AttributeRow label="Sections" value={formatCount(sections.length)} />
      {pipelines !== undefined && (
        <AttributeRow label={w.Lines} value={formatCount(pipelines)} />
      )}
      <AttributeRow
        label="Length"
        value={formatLength(km, unit)}
        meta="worked out"
      />
      {attributes &&
        sectionAttributes(w.key).map((attribute) => {
          const { words, unknown } = sharedValues(attribute, sections)
          return (
            <AttributeRow
              key={attribute}
              label={attribute}
              value={attribute === "First seen" ? (seen ?? words) : words}
              unknown={unknown}
            />
          )
        })}
    </GroupHead>
  )
}

/**
 * What several selected sections can be changed to, all at once and in
 * place: their pipeline (moved, taken out, or a new pipeline made of them)
 * and each fact they can take, which saves on every one of them.
 */
function SelectionEdits({ sections }: { sections: readonly ListedSection[] }) {
  const w = useWords()
  const { network } = useStudioData()
  const place = usePlace()
  const saveEdits = useSaveSectionEdits()
  const [editing, setEditing] = useState<{
    attribute: string
    part?: "unit"
  } | null>(null)
  const ids = sections.map((s) => s.id)
  const count = sectionsWords(sections.length)
  const pipelineIds = new Set(sections.map((s) => s.pipelineId))
  const allIn = pipelineIds.size === 1 ? [...pipelineIds][0] : undefined
  const pipeline =
    allIn != null ? network.pipelines.find((p) => p.id === allIn) : undefined
  // The facts a section's own Details edits, where every one can take them.
  const can = editableAttributes([...sections])
  const editable = (attribute: string) =>
    notTypedWords(attribute) === null &&
    can.includes(attribute) &&
    writableOnStore(attribute)
  const save = async (attribute: string, text: string) => {
    const { undo, replaced } = await saveEdits(
      ids,
      [{ attribute, value: text }],
      "",
      actionKey()
    )
    setEditing(null)
    toastSaved(savedWords(`Set ${attribute} on ${count}.`, replaced), undo, w)
  }
  return (
    <GroupHead title="Attributes">
      <PipelineFactRow
        value={
          pipeline ? (
            <span className="type-label text-strong-foreground">
              {pipelineLabel(pipeline)}
            </span>
          ) : (
            <span className="type-label text-muted-foreground">
              {placeWords(sections, network.pipelines, w)}
            </span>
          )
        }
        current={allIn ?? null}
        count={sections.length}
        name={count}
        onPick={(target) => {
          const to =
            target.kind === "pipeline"
              ? network.pipelines.find((p) => p.id === target.pipelineId)
              : undefined
          void place(
            ids,
            target,
            target.kind === "none"
              ? `${count} in no ${w.line} now.`
              : target.kind === "new"
                ? target.name
                  ? `Made the ${w.line} ${target.name} of ${count}.`
                  : `Made a ${w.line} of ${count}.`
                : `Moved ${count} to ${to ? pipelineLabel(to) : w.line}.`
          )
        }}
      />
      {sectionAttributes(w.key).map((attribute) => {
        const { words, unknown, one } = sharedValues(attribute, sections)
        const kind = factEditKind(attribute, usedValues(network, attribute))
        if (editing?.attribute === attribute)
          return (
            <RowGlide key={attribute} view="edit">
              <FactEdit
                label={attribute}
                initial={one ? valueWords(attribute, one) : ""}
                kind={kind}
                startOn={editing.part}
                saveWords={`Save on ${count}`}
                errorOf={(text) => typedError(attribute, text)}
                onSave={(text) => save(attribute, text)}
                onCancel={() => setEditing(null)}
              />
            </RowGlide>
          )
        return (
          <RowGlide key={attribute} view="read">
            <AttributeRow
              label={attribute}
              value={words}
              unknown={unknown}
              {...(editable(attribute) && {
                ...(unknown ? {} : valueParts(kind, words)),
                onEdit: (part?: "unit") => setEditing({ attribute, part }),
              })}
            />
          </RowGlide>
        )
      })}
    </GroupHead>
  )
}

/**
 * Details for a set of sections no one thing names: All sections,
 * Unplaced, or the selection (R15). Its name, how many it holds, then its
 * summary.
 */
export function SetSummary({
  reading,
}: {
  reading: Extract<Reading, { kind: "set" | "selection" }>
}) {
  const { kind, sections } = reading
  const requestFit = useStudio((s) => s.requestFit)
  const pipelines = new Set(
    sections.flatMap((s) => (s.pipelineId ? [s.pipelineId] : []))
  ).size
  return (
    <>
      <ReadingHead
        reading={reading}
        actions={
          sections.length > 0 && (
            <IconButton
              label="Zoom to"
              kind="tile"
              onClick={() =>
                requestFit(
                  unionBounds(sections.map((s) => geometryBounds(s.geometry))),
                  true
                )
              }
            >
              <Icon name="focus" />
            </IconButton>
          )
        }
      />
      {kind === "selection" && sections.length > 0 && (
        <SelectionEdits sections={sections} />
      )}
      <SectionsSummary
        title="Summary"
        sections={sections}
        pipelines={pipelines}
        attributes={kind === "set"}
        figure={kind === "selection" ? "length" : undefined}
      />
    </>
  )
}
