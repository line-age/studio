import { useState } from "react"

import { emptyWords } from "@/components/empty-words"
import { AttributeRow } from "@/components/attribute-row"
import { Unfold } from "@/components/unfold"
import { Icon } from "@/components/icons/icon"
import { IconButton } from "@/components/icon-button"
import { formatCount, pipelineLabel, type PipelineSummary } from "@/data/derive"
import { citedCount, valueWords } from "@/data/evidence"
import { lineAttributes } from "@/data/fact-catalogue"
import { entriesOf, shownValue } from "@/data/facts"
import { actionKey } from "@/data/store/write"
import { attributeStoreKey } from "@/data/store/to-network"
import { pipelineTypedError } from "@/data/store/write-edits"

import { toastSaved } from "../use-save-change"
import { useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import { useWords } from "../words-context"
import { ClaimsBlock } from "./claims-block"
import { ProposalDecide } from "./proposal-decide"
import { FactEdit } from "./fact-edit"
import {
  factEditKind,
  notTypedWords,
  usedValues,
  valueParts,
  type FactEditKind,
} from "./fact-edit-kind"
import { useFindSource } from "./find-source"
import { GroupHead } from "./group-head"
import { PipelineOnTheMap } from "./pipeline-on-the-map"
import { RowGlide } from "./row-glide"
import { ReadingHead } from "./reading-head"
import { SectionsSummary } from "./set-summary"

/** A pipeline's name: typed as text, since no two share one. */
const NAME = "Name"

/**
 * A pipeline's Details (Figma DetailsPanel for a pipeline; R14): its name,
 * then every attribute a pipeline has, a press on a value editing it and
 * its source word opening its claims; then Style: its colour, and whether
 * its line and name are drawn; then its sections together, worked out from them.
 */
export function PipelineDetails({ row }: { row: PipelineSummary }) {
  const w = useWords()
  const { undoable, network } = useStudioData()
  const findSource = useFindSource()
  const requestFit = useStudio((s) => s.requestFit)
  const [open, setOpen] = useState<string | null>(null)
  const [editing, setEditing] = useState<{
    attribute: string
    part?: "unit"
  } | null>(null)
  const pipeline = row.pipeline
  const claims = pipeline?.claims ?? []
  const label = pipeline ? pipelineLabel(pipeline) : row.label

  const save = async (attribute: string, text: string) => {
    if (!pipeline) return
    const undo = await undoable(
      {
        kind: "edit-pipeline",
        pipelineId: pipeline.id,
        edits: [{ attribute, value: text }],
        note: "",
      },
      actionKey()
    )
    setEditing(null)
    toastSaved(`Set ${attribute} on ${label}.`, undo, w)
  }

  const fact = (attribute: string) => {
    const mine = claims.filter((c) => c.attribute === attribute)
    const entries = mine.flatMap(entriesOf)
    const accepted = entries.filter((e) => e.state === "accepted")
    const key = attributeStoreKey(attribute) ?? attribute.toLowerCase()
    const said = shownValue(key, accepted)
    const value = said === null ? null : valueWords(attribute, said)
    const proposals = entries.length - accepted.length
    const n = mine.reduce((sum, c) => sum + citedCount(c.citations), 0)
    const isOpen = open === attribute
    const kind: FactEditKind =
      attribute === NAME
        ? { type: "text" }
        : factEditKind(attribute, usedValues(network, attribute))
    if (editing?.attribute === attribute) {
      return (
        <RowGlide key={attribute} view="edit">
          <FactEdit
            label={attribute}
            initial={value ?? ""}
            kind={kind}
            startOn={editing.part}
            errorOf={(text) => pipelineTypedError(attribute, text)}
            onSave={(text) => save(attribute, text)}
            onCancel={() => setEditing(null)}
          />
        </RowGlide>
      )
    }
    const meta = isOpen
      ? "Hide"
      : proposals > 0
        ? `${proposals} proposed`
        : value === null
          ? undefined
          : n === 0
            ? "by hand"
            : n === 1
              ? "1 source"
              : `${n} sources`
    const canEdit = pipeline !== undefined && notTypedWords(attribute) === null
    const parts = canEdit ? valueParts(kind, value) : { value }
    return (
      <RowGlide key={attribute} view="read">
        <AttributeRow
          label={attribute}
          {...parts}
          meta={meta}
          tone={isOpen ? "action" : proposals > 0 ? "proposed" : "muted"}
          open={isOpen}
          onOpen={() => {
            setEditing(null)
            setOpen(isOpen ? null : attribute)
          }}
          onEdit={
            canEdit ? (part) => setEditing({ attribute, part }) : undefined
          }
          onFind={
            pipeline
              ? () => findSource({ kind: "pipeline", pipeline }, attribute)
              : undefined
          }
        />
        <Unfold open={isOpen}>
          <div className="pt-1">
            <ClaimsBlock
              label={attribute}
              entries={entries}
              said={value}
              decide={
                pipeline
                  ? (entry, index) => (
                      <ProposalDecide
                        owner="pipeline"
                        ownerId={pipeline.id}
                        attribute={attribute}
                        entry={entry}
                        index={index}
                      />
                    )
                  : undefined
              }
              empty={emptyWords.nothingYet("claim")}
            >
              {!canEdit && (
                <p className="type-micro text-muted-foreground">
                  {notTypedWords(attribute) ?? emptyWords.notOffered}
                </p>
              )}
            </ClaimsBlock>
          </div>
        </Unfold>
      </RowGlide>
    )
  }

  return (
    <>
      <ReadingHead
        reading={{ kind: "pipeline", row }}
        actions={
          row.bounds && (
            <IconButton
              label="Zoom to"
              kind="tile"
              onClick={() => requestFit(row.bounds, true)}
            >
              <Icon name="focus" />
            </IconButton>
          )
        }
      />
      <GroupHead title="Attributes">
        {lineAttributes(w.key).map(fact)}
      </GroupHead>
      <PipelineOnTheMap pipelineId={row.id} />
      <SectionsSummary
        title={
          row.sections.length === 1
            ? "Its 1 section"
            : `All ${formatCount(row.sections.length)} sections`
        }
        sections={row.sections}
        folded
      />
    </>
  )
}
