import { useState } from "react"

import { Icon } from "@/components/icons/icon"
import { IconButton } from "@/components/icon-button"
import { Button } from "@/components/ui/button"
import {
  editableAttributes,
  geometryBounds,
  lengthKm,
  pipelineLabel,
  sectionLabel,
} from "@/data/derive"
import { useSectionDetail } from "@/data/detail-store"
import { citedCount, valueWords } from "@/data/evidence"
import { sectionAttributes } from "@/data/fact-catalogue"
import { entriesOf } from "@/data/facts"
import type { ClaimValue, Section } from "@/data/schema"
import { formatLength } from "@/data/length-unit"
import { NOT_EDITABLE_ON_SECTION } from "@/data/status"
import { typedError, writableOnStore } from "@/data/store/write-edits"

import { toastSaved } from "../use-save-change"
import {
  editStart,
  savedWords,
  useSaveSectionEdits,
} from "../panels/section-edits"
import { useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import { useLengthUnit } from "../units/length-unit-store"
import { useWords } from "../words-context"
import { emptyWords } from "@/components/empty-words"
import { AttributeRow } from "@/components/attribute-row"
import { Unfold } from "@/components/unfold"
import { ClaimsBlock } from "./claims-block"
import { FactEdit } from "./fact-edit"
import {
  factEditKind,
  notTypedWords,
  usedValues,
  valueParts,
} from "./fact-edit-kind"
import { useFindSource } from "./find-source"
import { PipelineFactRow } from "./pipeline-fact-row"
import { usePlace } from "./pipeline-pick"
import { GroupHead } from "./group-head"
import { RowGlide } from "./row-glide"
import { ReadingHead } from "./reading-head"
import { ProposalDecide } from "./proposal-decide"

/** Whether a person can set this fact of the section here. */
function editable(section: Section, attribute: string): boolean {
  return (
    notTypedWords(attribute) === null &&
    editableAttributes([section]).includes(attribute) &&
    writableOnStore(attribute)
  )
}

/**
 * A section's Details (Figma DetailsPanel, `8:702`; R13): its name and
 * code, then Pipeline (a link), every attribute its network has and Traced
 * by, then Length and State, worked out. A press on a fact a person can set
 * edits it in its row (saved as "Entered by hand"); its source word opens
 * its claims and their citations, one fact at a time. A press on any other
 * fact opens its claims and says where it is set.
 */
export function SectionDetails({ section }: { section: Section }) {
  const w = useWords()
  const unit = useLengthUnit()
  const { network, statesOf } = useStudioData()
  const { detail, status, retry } = useSectionDetail(section)
  const opened = useStudio((s) => s.openFact)
  const openCitation = useStudio((s) => s.openCitation)
  const closeCitation = useStudio((s) => s.closeCitation)
  const setClicked = useStudio((s) => s.setClicked)
  const requestFit = useStudio((s) => s.requestFit)
  const findSource = useFindSource()
  const place = usePlace()
  const saveEdits = useSaveSectionEdits()
  const [editing, setEditing] = useState<{
    attribute: string
    part?: "unit"
  } | null>(null)
  const openAttribute =
    opened?.sectionId === section.id ? opened.attribute : null
  const pipeline = section.pipelineId
    ? network.pipelines.find((p) => p.id === section.pipelineId)
    : undefined
  const proposedIn = pipeline
    ? []
    : section.proposedMemberships.flatMap((m) => {
        const p = network.pipelines.find((x) => x.id === m.pipelineId)
        return p ? [p] : []
      })
  const facts = [
    ...(section.values.some((v) => v.attribute === "Name") ? ["Name"] : []),
    ...sectionAttributes(w.key),
  ]
  const states = statesOf.get(section.id) ?? []
  const name = sectionLabel(section)
  const toggle = (attribute: string) => {
    setEditing(null)
    if (openAttribute === attribute) closeCitation()
    else openCitation(section.id, attribute)
  }
  const save = async (attribute: string, text: string) => {
    const result = await saveEdits(
      [section.id],
      [{ attribute, value: text }],
      ""
    )
    setEditing(null)
    toastSaved(
      savedWords(`Set ${attribute} on ${name}.`, result.replaced),
      result.undo,
      w
    )
  }

  const row = (attribute: string) => {
    const value: ClaimValue | undefined = section.values.find(
      (v) => v.attribute === attribute
    )
    const claim = detail?.claims.find((c) => c.attribute === attribute)
    const entries = claim ? entriesOf(claim) : []
    const open = openAttribute === attribute
    const shown =
      value?.value == null ? null : valueWords(attribute, value.value)
    const kind = factEditKind(attribute, usedValues(network, attribute))
    if (editing?.attribute === attribute) {
      return (
        <RowGlide key={attribute} view="edit">
          <FactEdit
            label={attribute}
            initial={editStart(attribute, shown)}
            kind={kind}
            startOn={editing.part}
            errorOf={(text) => typedError(attribute, text)}
            onSave={(text) => save(attribute, text)}
            onCancel={() => setEditing(null)}
          />
        </RowGlide>
      )
    }
    const n = citedCount(claim?.citations)
    const proposals = value?.proposals ?? 0
    const meta = open
      ? "Hide"
      : shown === null
        ? proposals > 0
          ? `${proposals} proposed`
          : attribute === "Geometry"
            ? undefined
            : "Search"
        : proposals > 0
          ? `${proposals} proposed`
          : value?.fromPipeline
            ? `from ${w.line}`
            : status === "loading"
              ? undefined
              : n > 0
                ? n === 1
                  ? "1 source"
                  : `${n} sources`
                : "by hand"
    const find =
      attribute === "Geometry"
        ? undefined
        : () => findSource({ kind: "section", section }, attribute)
    const canEdit = editable(section, attribute)
    const parts = canEdit ? valueParts(kind, shown) : { value: shown }
    const searching = find && !open && shown === null && proposals === 0
    return (
      <RowGlide key={attribute} view="read">
        <AttributeRow
          label={attribute}
          {...parts}
          meta={meta}
          tone={
            open || searching ? "action" : proposals > 0 ? "proposed" : "muted"
          }
          onMeta={searching ? find : undefined}
          onFind={find}
          notice={value?.notice}
          open={open}
          onOpen={() => toggle(attribute)}
          onEdit={
            canEdit ? (part) => setEditing({ attribute, part }) : undefined
          }
        />
        <Unfold open={open}>
          <div className="pt-1">
            <ClaimsBlock
              label={attribute}
              entries={entries}
              said={shown}
              decide={(entry, index) =>
                entry.inheritedFrom ? null : (
                  <ProposalDecide
                    owner="section"
                    ownerId={section.id}
                    attribute={attribute}
                    entry={entry}
                    index={index}
                  />
                )
              }
              empty={
                status === "loading"
                  ? "Reading the sources"
                  : status === "failed"
                    ? "Could not read the sources."
                    : emptyWords.nothingYet("claim")
              }
            >
              {(status === "failed" || !canEdit) && (
                <div className="flex items-center gap-1.5">
                  {status === "failed" && (
                    <Button variant="outline" size="xs" onClick={retry}>
                      Try again
                    </Button>
                  )}
                  {!canEdit && (
                    <p className="type-micro text-muted-foreground">
                      {NOT_EDITABLE_ON_SECTION.includes(attribute)
                        ? `${attribute} is set on the ${w.line}.`
                        : (notTypedWords(attribute) ?? emptyWords.notOffered)}
                      {NOT_EDITABLE_ON_SECTION.includes(attribute) &&
                        pipeline && (
                          <>
                            {" "}
                            <button
                              type="button"
                              onClick={() =>
                                setClicked({
                                  kind: "pipeline",
                                  id: pipeline.id,
                                })
                              }
                              className="rounded-sm text-link outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
                            >
                              Open {pipelineLabel(pipeline)}
                            </button>
                          </>
                        )}
                    </p>
                  )}
                </div>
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
        reading={{ kind: "section", section }}
        actions={
          <IconButton
            label="Zoom to"
            kind="tile"
            onClick={() => requestFit(geometryBounds(section.geometry), true)}
          >
            <Icon name="focus" />
          </IconButton>
        }
      />
      <GroupHead title="Attributes">
        <PipelineFactRow
          value={
            pipeline ? (
              <button
                type="button"
                onClick={() =>
                  setClicked({ kind: "pipeline", id: pipeline.id })
                }
                className="min-w-0 rounded-sm text-left type-label break-words text-link outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                {pipelineLabel(pipeline)}
              </button>
            ) : proposedIn[0] ? (
              <span className="type-label text-state-proposed">
                Proposed for {pipelineLabel(proposedIn[0])}
              </span>
            ) : (
              <span className="type-label text-muted-foreground">
                In no {w.line}
              </span>
            )
          }
          current={section.pipelineId}
          count={1}
          name={name}
          onPick={(target) => {
            const to =
              target.kind === "pipeline"
                ? network.pipelines.find((p) => p.id === target.pipelineId)
                : undefined
            void place(
              [section.id],
              target,
              target.kind === "none"
                ? `${name} is in no ${w.line} now.`
                : target.kind === "new"
                  ? `Made a ${w.line} of ${name}.`
                  : `Moved ${name} to ${to ? pipelineLabel(to) : w.line}.`
            )
          }}
        />
        {facts.map(row)}
        <AttributeRow
          label="Traced by"
          value={section.tracedBy?.name ?? null}
        />
      </GroupHead>
      <GroupHead title="Worked out">
        <AttributeRow
          label="Length"
          value={formatLength(lengthKm(section), unit)}
        />
        <AttributeRow
          label="State"
          value={states.length > 0 ? states.join(", ") : null}
        />
      </GroupHead>
    </>
  )
}
