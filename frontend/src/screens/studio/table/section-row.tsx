import { useState } from "react"

import { toastFailed, toastKept } from "@/components/toast"
import { Icon } from "@/components/icons/icon"
import { IconButton } from "@/components/icon-button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { emptyWords } from "@/components/empty-words"
import { geometryBounds, type ListedSection } from "@/data/derive"
import { dataSource } from "@/data/load-network"
import { typedError, writableOnStore } from "@/data/store/write-edits"
import {
  actionKey,
  messageWords,
  NOT_SAVED,
  WriteError,
  type Target,
} from "@/data/store/write"
import type { NetworkWords } from "@/data/network-words"
import { cn } from "@/lib/utils"

import { toastSaved } from "../use-save-change"
import { useRegions } from "../left-panel-context"
import {
  editStart,
  savedWords,
  useSaveSectionEdits,
} from "../panels/section-edits"
import { useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import { useWords } from "../words-context"
import { Cell, Filler } from "./cell"
import {
  factEditKind,
  notTypedWords,
  usedValues,
} from "../details/fact-edit-kind"
import { CellEdit } from "./cell-edit"
import { ChooseOrAdd } from "./choose-or-add"
import type { TableColumn } from "./columns"
import { useColumnContext } from "./use-shown-sections"

/** A failed save in a toast: nothing changed, and why. */
function toastNotSaved(error: unknown, w: NetworkWords) {
  if (error instanceof WriteError)
    toastFailed(messageWords(error, w), error.detail)
  else
    toastFailed(NOT_SAVED, error instanceof Error ? error.message : undefined)
}

/**
 * One section's row (Figma TableRow, `6:379`). The name goes to the
 * section; a fact a person can type edits in its cell; the pipeline cell
 * puts the section in a pipeline, moves it or takes it out; a worked-out
 * cell says, when clicked, why it does not edit.
 */
export function SectionRow({
  section,
  index,
  columns,
  selected,
  rowIndex,
  onFocus,
}: {
  section: ListedSection
  index: number
  columns: readonly TableColumn[]
  selected: boolean
  /** Its place among every row of the table, drawn or not, for a screen reader. */
  rowIndex?: number
  /** Focus came into the row, or into a menu or field it opened. */
  onFocus?: () => void
}) {
  const w = useWords()
  const ctx = useColumnContext()
  const goTo = useGoToSection()
  const save = useSaveSectionEdits()
  const { undoable, network } = useStudioData()
  const [editing, setEditing] = useState<string | null>(null)
  const selecting = useStudio((s) => s.selection.size > 0)
  const name = section.name ?? section.code

  const saveText = (attribute: string) => async (text: string) => {
    try {
      const { undo, replaced } = await save(
        [section.id],
        [{ attribute, value: text }],
        ""
      )
      const said = `Updated ${attribute} on ${name}.`
      if (replaced.length > 0) toastKept(said, savedWords("", replaced))
      else toastSaved(said, undo, w)
      setEditing(null)
    } catch (error) {
      toastNotSaved(error, w)
      // The cell stays open with the reason, as Details' field does.
      throw error
    }
  }
  const place = async (target: Target, said: string) => {
    try {
      const undo = await undoable(
        { kind: "place", sectionIds: [section.id], target },
        actionKey()
      )
      toastSaved(said, undo, w)
    } catch (error) {
      toastNotSaved(error, w)
    }
  }

  const cellOf = (c: TableColumn) => {
    const value = c.text(section, ctx)
    const label = c.label(w)
    const proposals = c.proposals?.(section, w) ?? 0
    if (c.name)
      return (
        <Cell
          key={c.id}
          kind="name"
          value={value}
          label={`Go to ${value ?? section.code} on the map`}
          onClick={() => goTo(section)}
        />
      )
    if (c.id === "pipeline")
      return (
        <Cell
          key={c.id}
          value={value}
          none={c.none?.(w)}
          hint={`, change the ${w.line}`}
          wrap={(button) => (
            <ChooseOrAdd
              trigger={button}
              label={`${w.Line} of ${name}`}
              choices={network.pipelines.map((p) => ({
                id: p.id,
                label: p.name ?? p.code,
              }))}
              chosen={section.pipelineId}
              none={`In no ${w.line}`}
              onChoose={(id) => {
                const to = network.pipelines.find((p) => p.id === id)
                void place(
                  { kind: "pipeline", pipelineId: id },
                  `Moved ${name} to ${to?.name ?? to?.code ?? id}.`
                )
              }}
              onAdd={(newName) =>
                void place(
                  { kind: "new", name: newName },
                  `Made the ${w.line} ${newName} with ${name}.`
                )
              }
              onNone={() =>
                void place(
                  { kind: "none" },
                  `Removed ${name} from its ${w.line}.`
                )
              }
            />
          )}
        />
      )
    const attribute = c.attribute?.(w) ?? null
    const why =
      c.fixed ??
      (attribute === null ? null : notTypedWords(attribute)) ??
      (attribute === null ||
      (dataSource() === "store" && !writableOnStore(attribute))
        ? emptyWords.notOffered
        : null)
    if (why !== null || attribute === null)
      return (
        <Cell
          key={c.id}
          value={value}
          proposals={proposals}
          hint=", why it does not edit"
          wrap={(button) => (
            <Popover>
              <PopoverTrigger render={button} />
              <PopoverContent
                aria-label={`${label} does not edit`}
                align="start"
                className="w-64 type-label"
              >
                {why}
              </PopoverContent>
            </Popover>
          )}
        />
      )
    return (
      <Cell
        key={c.id}
        value={value}
        proposals={proposals}
        hint={`, edit ${label}`}
        editing={editing === c.id}
        onClick={() => setEditing(c.id)}
      >
        {editing === c.id ? (
          <CellEdit
            label={`${label} of ${name}`}
            fact={label}
            initial={editStart(attribute, value)}
            kind={factEditKind(attribute, usedValues(network, attribute))}
            check={(text) => typedError(attribute, text)}
            onSave={saveText(attribute)}
            onCancel={() => setEditing(null)}
          />
        ) : undefined}
      </Cell>
    )
  }

  const boxShown = selected || selecting
  return (
    <tr
      aria-selected={selected}
      aria-rowindex={rowIndex}
      onFocus={onFocus}
      onPointerEnter={() => useStudio.getState().pointAtMany([section.id])}
      onPointerLeave={() => useStudio.getState().pointAtMany(null)}
      className={cn(
        "group/row",
        selected ? "bg-primary-subtle" : "hover:bg-band"
      )}
    >
      {/* The row's number gives way to its box on hover, on focus and while
          anything is selected: ticking several rows selects several. */}
      <Cell kind="index" value={String(index)}>
        <div className="relative flex h-[calc(var(--spacing-table-row)-1px)] items-center justify-center">
          <span
            aria-hidden
            className={cn(
              "type-micro text-muted-foreground",
              boxShown
                ? "invisible"
                : "group-focus-within/row:invisible group-hover/row:invisible"
            )}
          >
            {index}
          </span>
          <Checkbox
            aria-label={`Select ${name}`}
            checked={selected}
            onCheckedChange={() =>
              useStudio.getState().toggleSelected([section.id])
            }
            className={cn(
              "absolute",
              !boxShown &&
                "opacity-0 group-focus-within/row:opacity-100 group-hover/row:opacity-100 focus-visible:opacity-100"
            )}
          />
        </div>
      </Cell>
      <td className="h-table-row border-r border-b border-border-subtle p-0">
        <div className="flex h-[calc(var(--spacing-table-row)-1px)] items-center justify-center">
          <IconButton
            label={`Zoom to ${name}`}
            className="size-6"
            onClick={() =>
              useStudio
                .getState()
                .requestFit(geometryBounds(section.geometry), true)
            }
          >
            <Icon name="focus" className="size-4" />
          </IconButton>
        </div>
      </td>
      {columns.map(cellOf)}
      <Filler />
    </tr>
  )
}

/**
 * A section's name, clicked: that one section is selected, Details shows
 * it, the right panel opens and the map goes to it.
 */
function useGoToSection() {
  const { show } = useRegions()
  return (section: ListedSection) => {
    const s = useStudio.getState()
    s.selectSection(section.id)
    s.setClicked({ kind: "section", id: section.id })
    s.requestFit(geometryBounds(section.geometry))
    show("right")
  }
}
