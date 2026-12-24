import { useState } from "react"

import { emptyWords } from "@/components/empty-words"
import { AttributeRow } from "@/components/attribute-row"
import { Icon } from "@/components/icons/icon"
import { IconButton } from "@/components/icon-button"
import { StatusWord } from "@/components/status-word"
import { Button } from "@/components/ui/button"
import { pipelineLabel, type PipelineSummary } from "@/data/derive"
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
import { factEditKind, notTypedWords, usedValues } from "./fact-edit-kind"
import { useFindSource } from "./find-source"
import { GroupHead } from "./group-head"
import { PipelineOnTheMap } from "./pipeline-on-the-map"
import { PanelName } from "./panel-name"
import { SectionsSummary, sectionsWords } from "./set-summary"

/** A pipeline's name: typed as text, since no two share one. */
const NAME = "Name"

/**
 * A pipeline's Details (Figma DetailsPanel for a pipeline; R14): its name,
 * then every attribute a pipeline has, each opening in place to its
 * claims and editing there; then Its sections, worked out from them; then
 * On the map: its colour, its label and whether its lines are drawn.
 */
export function PipelineDetails({ row }: { row: PipelineSummary }) {
  const w = useWords()
  const { undoable, network } = useStudioData()
  const findSource = useFindSource()
  const requestFit = useStudio((s) => s.requestFit)
  const [open, setOpen] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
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
    if (editing === attribute) {
      return (
        <FactEdit
          key={attribute}
          label={attribute}
          initial={value ?? ""}
          kind={
            attribute === NAME
              ? { type: "text" }
              : factEditKind(attribute, usedValues(network, attribute))
          }
          errorOf={(text) => pipelineTypedError(attribute, text)}
          onSave={(text) => save(attribute, text)}
          onCancel={() => setEditing(null)}
        />
      )
    }
    const meta = isOpen
      ? entries.length === 0
        ? "Hide"
        : `Hide · ${entries.length === 1 ? "1 claim" : `${entries.length} claims`}`
      : proposals > 0
        ? `${proposals} proposed`
        : value === null
          ? undefined
          : n === 0
            ? "by hand"
            : n === 1
              ? "1 source"
              : `${n} sources`
    return (
      <div key={attribute} className="flex flex-col gap-1">
        <AttributeRow
          label={attribute}
          value={value}
          meta={meta}
          tone={isOpen ? "action" : proposals > 0 ? "proposed" : "muted"}
          open={isOpen}
          onOpen={() => {
            setEditing(null)
            setOpen(isOpen ? null : attribute)
          }}
          onFind={
            pipeline
              ? () => findSource({ kind: "pipeline", pipeline }, attribute)
              : undefined
          }
        />
        {isOpen && (
          <ClaimsBlock
            label={attribute}
            entries={entries}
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
            {pipeline && notTypedWords(attribute) === null && (
              <div>
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => setEditing(attribute)}
                >
                  Edit
                </Button>
              </div>
            )}
          </ClaimsBlock>
        )}
      </div>
    )
  }

  return (
    <>
      <PanelName
        name={
          pipeline?.name === null ? (
            <span className="flex items-baseline gap-1.5">
              <StatusWord kind="unknown">Unknown name</StatusWord>
              <span className="type-meta text-muted-foreground">
                {pipeline.code}
              </span>
            </span>
          ) : (
            label
          )
        }
        kind={`${w.Line} · ${sectionsWords(row.sections.length)}`}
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
      <SectionsSummary title="Its sections" sections={row.sections} />
      <PipelineOnTheMap pipelineId={row.id} />
    </>
  )
}
