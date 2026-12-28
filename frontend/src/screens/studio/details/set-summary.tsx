import { useState } from "react"

import { Icon } from "@/components/icons/icon"
import { IconButton } from "@/components/icon-button"
import { AttributeRow } from "@/components/attribute-row"
import { Unfold } from "@/components/unfold"
import {
  firstSeenEditionId,
  pipelineLabel,
  formatCount,
  plural,
  unionBounds,
  yearsWords,
  geometryBounds,
  type ListedSection,
} from "@/data/derive"
import { valueWords } from "@/data/evidence"
import { allowsSeveral } from "@/data/facts"
import { sectionAttributes } from "@/data/fact-catalogue"
import { formatLength } from "@/data/length-unit"
import { attributeStoreKey } from "@/data/store/to-network"
import { actionKey } from "@/data/store/write"
import { typedError } from "@/data/store/write-edits"

import { savedWords, useSaveSectionEdits } from "../panels/section-edits"
import { toastSaved } from "../use-save-change"
import { useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import { useLengthUnit } from "../units/length-unit-store"
import { useWords } from "../words-context"
import { ChangeLines } from "./change-lines"
import { FactEdit } from "./fact-edit"
import {
  factEditKind,
  sinceError,
  sinceValid,
  type FactEditKind,
  typedByHand,
  usedValues,
  valueParts,
} from "./fact-edit-kind"
import { GroupHead } from "./group-head"
import { NewPipeline } from "./new-pipeline"
import { PipelineFactRow } from "./pipeline-fact-row"
import { usePlace } from "./pipeline-pick"
import type { Reading } from "./reading"
import { SharedRow } from "./shared-row"
import { SelectedSections } from "./selected-sections"
import { heldValue, sharedValues } from "./shared-values"
import { RowGlide } from "./row-glide"
import { ValueList } from "./value-list"
import { placeWords, ReadingHead, sectionsWords, totalKm } from "./reading-head"

/** The years a set's sections are first seen in: "1931 to 1937". */
function firstSeenWords(
  sections: readonly ListedSection[],
  editionYears: ReadonlyMap<string, number>
): string | undefined {
  const years = sections.flatMap((s) => {
    const id = firstSeenEditionId(s, editionYears)
    const year = id ? editionYears.get(id) : undefined
    return year === undefined ? [] : [year]
  })
  return yearsWords(years) ?? undefined
}

/**
 * What a set of sections says, one line per attribute (design 1). How many they
 * are and how long stand in the heading above, or in the group's own title and
 * figure for a pipeline's sections.
 */
export function SectionsSummary({
  title,
  sections,
  folded = false,
}: {
  /** The group's heading: "All 7 sections", "Attributes". */
  title: string
  sections: readonly ListedSection[]
  /** Starts folded, saying how long they are together. */
  folded?: boolean
}) {
  const w = useWords()
  const unit = useLengthUnit()
  const { editionYears } = useStudioData()
  const seen = firstSeenWords(sections, editionYears)
  return (
    <GroupHead
      title={title}
      folded={folded}
      figure={folded ? formatLength(totalKm(sections), unit) : undefined}
    >
      {sectionAttributes(w.key).map((attribute) => {
        const { known, unknown } = sharedValues(attribute, sections)
        return (
          <SharedRow
            key={attribute}
            label={attribute}
            known={known}
            unknown={unknown}
            says={attribute === "First seen" ? seen : undefined}
          />
        )
      })}
    </GroupHead>
  )
}

/** Whether a section may have several values of the fact at once (owner). */
function holdsSeveral(attribute: string): boolean {
  const key = attributeStoreKey(attribute)
  return key !== null && allowsSeveral(key)
}

/** The words a fact is picked from, each with how many sections say it now. */
function countedWords(
  kind: FactEditKind,
  known: readonly { value: string; count: number }[]
): FactEditKind {
  if (kind.type !== "word") return kind
  return {
    ...kind,
    words: kind.words.map((word) => {
      const now = known.find((k) => k.value === word.label)
      return now ? { ...word, note: `${formatCount(now.count)} now` } : word
    }),
  }
}

/**
 * What several selected sections can be changed to, all at once and in
 * place: their pipeline (moved, taken out, or a new pipeline made of them)
 * and each fact they can take, which saves on every one of them.
 */
function SelectionEdits({ sections }: { sections: readonly ListedSection[] }) {
  const w = useWords()
  const { network, editionYears } = useStudioData()
  const place = usePlace()
  const saveEdits = useSaveSectionEdits()
  const [editing, setEditing] = useState<{
    attribute: string
    part?: "unit"
    on: string
  } | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [naming, setNaming] = useState<string | null>(null)
  const ids = sections.map((s) => s.id)
  const picked = ids.join()
  const seen = firstSeenWords(sections, editionYears)
  const count = sectionsWords(sections.length)
  const pipelineIds = new Set(sections.map((s) => s.pipelineId))
  const allIn = pipelineIds.size === 1 ? [...pipelineIds][0] : undefined
  const pipeline =
    allIn != null ? network.pipelines.find((p) => p.id === allIn) : undefined
  // A section that says the value already is left as it is.
  const changing = (attribute: string, text: string, since?: string) =>
    sections.filter((s) => {
      const held = heldValue(s, attribute)
      return (
        held === null ||
        since !== undefined ||
        valueWords(attribute, held) !== valueWords(attribute, text)
      )
    })
  const save = async (attribute: string, text: string, since?: string) => {
    const changed = changing(attribute, text, since)
    const { undo, replaced } = await saveEdits(
      changed.map((s) => s.id),
      [{ attribute, value: text, ...sinceValid(since) }],
      "",
      actionKey()
    )
    setEditing(null)
    toastSaved(
      savedWords(
        `Set ${attribute} on ${sectionsWords(changed.length)}.`,
        replaced
      ),
      undo,
      w
    )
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
              : `Moved ${count} to ${to ? pipelineLabel(to) : w.line}.`
          )
        }}
        onNew={sections.length > 1 ? setNaming : undefined}
      />
      {naming !== null && (
        <NewPipeline
          sections={sections}
          name={naming}
          onClose={() => setNaming(null)}
        />
      )}
      {["Name", ...sectionAttributes(w.key)].map((attribute) => {
        const { known, unknown, one } = sharedValues(attribute, sections)
        if (!typedByHand(attribute))
          return (
            <SharedRow
              key={attribute}
              label={attribute}
              known={known}
              unknown={unknown}
              says={attribute === "First seen" ? seen : undefined}
            />
          )
        const kind = countedWords(
          factEditKind(attribute, usedValues(network, attribute)),
          known
        )
        if (editing?.attribute === attribute && editing.on === picked)
          return (
            <RowGlide key={attribute} view="edit">
              <FactEdit
                label={attribute}
                initial={one ? valueWords(attribute, one) : ""}
                kind={kind}
                startOn={editing.part}
                saveWords={(text, since) =>
                  `Save on ${sectionsWords(changing(attribute, text, since).length)}`
                }
                changes={(text, since) => {
                  const now = sharedValues(
                    attribute,
                    changing(attribute, text, since)
                  )
                  return (
                    <ChangeLines
                      to={valueWords(attribute, text)}
                      known={now.known}
                      unknown={now.unknown}
                      adds={holdsSeveral(attribute)}
                    />
                  )
                }}
                errorOf={(text, since) =>
                  typedError(attribute, text) ??
                  sinceError(kind, since, known.length > 0)
                }
                onSave={(text, since) => save(attribute, text, since)}
                onCancel={() => setEditing(null)}
              />
            </RowGlide>
          )
        return (
          <RowGlide key={attribute} view="read">
            <AttributeRow
              label={attribute}
              value={known[0]?.value ?? null}
              {...(one !== null && valueParts(kind, known[0].value))}
              unknown={
                known.length > 0 && unknown > 0
                  ? `${formatCount(unknown)} Unknown`
                  : undefined
              }
              meta={
                known.length < 2
                  ? undefined
                  : open === attribute
                    ? "Hide"
                    : plural(known.length, "value")
              }
              tone={open === attribute ? "action" : "muted"}
              open={open === attribute && known.length > 1}
              onOpen={() => setOpen(open === attribute ? null : attribute)}
              onEdit={(part) => {
                setOpen(null)
                setEditing({ attribute, part, on: picked })
              }}
            />
            <Unfold open={open === attribute && known.length > 1}>
              <ValueList label={attribute} known={known} unknown={unknown} />
            </Unfold>
          </RowGlide>
        )
      })}
    </GroupHead>
  )
}

/**
 * Details for a set of sections no one thing names: All sections,
 * Unplaced, or the selection (R15). Its name, how many it holds, then what
 * they say.
 */
export function SetSummary({
  reading,
}: {
  reading: Extract<Reading, { kind: "set" | "selection" }>
}) {
  const { kind, sections } = reading
  const requestFit = useStudio((s) => s.requestFit)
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
      {kind === "selection"
        ? sections.length > 0 && (
            <>
              <SelectionEdits sections={sections} />
              <SelectedSections sections={sections} />
            </>
          )
        : sections.length > 0 && (
            <SectionsSummary title="Attributes" sections={sections} />
          )}
    </>
  )
}
