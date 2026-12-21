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
  geometryBounds,
  type ListedSection,
} from "@/data/derive"
import { valueWords } from "@/data/evidence"
import { formatLength } from "@/data/length-unit"
import { actionKey } from "@/data/store/write"
import { dataSource } from "@/data/load-network"
import { typedError, writableOnStore } from "@/data/store/write-edits"

import { savedWords, useSaveSectionEdits } from "../panels/section-edits"
import { toastSaved } from "../use-save-change"
import { useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import { useLengthUnit } from "../units/length-unit-store"
import { useWords } from "../words-context"
import { FactEdit } from "./fact-edit"
import { factEditKind, usedValues } from "./fact-edit-kind"
import { GroupHead } from "./group-head"
import { PipelineFactRow } from "./pipeline-fact-row"
import { usePlace } from "./pipeline-pick"
import { PanelName } from "./panel-name"

/** "1 section", "38 sections". */
export const sectionsWords = (n: number) =>
  n === 1 ? "1 section" : `${formatCount(n)} sections`

/**
 * What a set of sections comes to, as rows (R14, R15): how many, how long,
 * the first year a map shows one, and per fact how many have it Unknown.
 * Every number is worked out from the sections; none is a claim.
 */
export function SectionsSummary({
  title,
  sections,
  pipelines,
}: {
  /** The group's heading: "Its sections", "Summary". */
  title: string
  sections: readonly ListedSection[]
  /** How many pipelines they are in, where the set may span several. */
  pipelines?: number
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
  const facts = [
    "Owner",
    "Operator",
    ...(w.size ? [w.size.attribute] : []),
    "First seen",
    "Last seen",
  ]
  const unknown = facts.flatMap((fact) => {
    const n = sections.filter(
      (s) =>
        (s.values.find((v) => v.attribute === fact)?.value ?? null) === null
    ).length
    return n > 0 ? [{ fact, n }] : []
  })
  return (
    <>
      <GroupHead title={title}>
        <AttributeRow label="Sections" value={formatCount(sections.length)} />
        {pipelines !== undefined && (
          <AttributeRow label={w.Lines} value={formatCount(pipelines)} />
        )}
        <AttributeRow
          label="Length"
          value={formatLength(km, unit)}
          meta="worked out"
        />
        <AttributeRow
          label="First seen"
          value={years.length > 0 ? String(Math.min(...years)) : null}
        />
      </GroupHead>
      {unknown.length > 0 && (
        <GroupHead title="Unknown">
          {unknown.map(({ fact, n }) => (
            <AttributeRow
              key={fact}
              label={fact}
              value={`${sectionsWords(n)} of ${formatCount(sections.length)}`}
            />
          ))}
        </GroupHead>
      )}
    </>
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
  const [editing, setEditing] = useState<string | null>(null)
  const ids = sections.map((s) => s.id)
  const count = sectionsWords(sections.length)
  const pipelineIds = new Set(sections.map((s) => s.pipelineId))
  const allIn = pipelineIds.size === 1 ? [...pipelineIds][0] : undefined
  const pipeline =
    allIn != null ? network.pipelines.find((p) => p.id === allIn) : undefined
  const valuesOf = (attribute: string) =>
    new Set(
      sections.map(
        (s) => s.values.find((v) => v.attribute === attribute)?.value ?? null
      )
    )
  // The facts a section's own Details edits, where every one can take them.
  const can = editableAttributes([...sections])
  const editable = [
    ...(w.size ? [w.size.attribute] : []),
    "First seen",
    "Last seen",
  ].filter(
    (attribute) =>
      can.includes(attribute) &&
      (dataSource() !== "store" || writableOnStore(attribute))
  )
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
          ) : allIn === null ? (
            <span className="type-label text-muted-foreground">
              In no {w.line}
            </span>
          ) : (
            <span className="type-label text-muted-foreground">
              {`${formatCount(pipelineIds.size)} ${w.lines}`}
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
      {editable.map((attribute) => {
        const values = valuesOf(attribute)
        const one = values.size === 1 ? [...values][0] : undefined
        if (editing === attribute)
          return (
            <FactEdit
              key={attribute}
              label={attribute}
              initial={one ? valueWords(attribute, one) : ""}
              kind={factEditKind(attribute, usedValues(network, attribute))}
              errorOf={(text) => typedError(attribute, text)}
              onSave={(text) => save(attribute, text)}
              onCancel={() => setEditing(null)}
            />
          )
        return (
          <AttributeRow
            key={attribute}
            label={attribute}
            value={
              one === undefined
                ? "Mixed"
                : one === null
                  ? null
                  : valueWords(attribute, one)
            }
            meta="Edit"
            tone="action"
            onOpen={() => setEditing(attribute)}
          />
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
  name,
  kind,
  sections,
}: {
  /** "All sections", "Unplaced", "Selection". */
  name: string
  /** "Set", "Selection". */
  kind: string
  sections: readonly ListedSection[]
}) {
  const requestFit = useStudio((s) => s.requestFit)
  const pipelines = new Set(
    sections.flatMap((s) => (s.pipelineId ? [s.pipelineId] : []))
  ).size
  return (
    <>
      <PanelName
        name={name}
        kind={`${kind} · ${sectionsWords(sections.length)}`}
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
      {kind === "Selection" && sections.length > 0 && (
        <SelectionEdits sections={sections} />
      )}
      <SectionsSummary
        title="Summary"
        sections={sections}
        pipelines={pipelines}
      />
    </>
  )
}
