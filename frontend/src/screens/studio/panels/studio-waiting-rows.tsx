import { useRef, useState } from "react"

import { DoneAction, DoneLine, DoneMark } from "@/components/done-line"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { WaitingRow } from "@/components/waiting-row"
import type { Change } from "@/data/changes"
import {
  editableAttributes,
  listWords,
  pipelineLabel,
  plural,
  sectionLabel,
  type SectionEdit,
} from "@/data/derive"
import type { Network, Section } from "@/data/schema"
import { actionKey, messageWords, WriteError } from "@/data/store/write"
import { pipelineTypedError, typedError } from "@/data/store/write-edits"

import { factEditKind } from "../details/fact-edit-kind"
import { useStudioData } from "../studio-data"
import { useStudio, type Editing } from "../studio-store"
import { useWords } from "../words-context"
import { savedWords, useSaveSectionEdits } from "./section-edits"

/*
 * A change made from a menu, as a waiting row in the Agent (redesign: no
 * windows; KTD8). Studio makes the row, never the Agent, and it is never
 * sent to the Agent as an outcome. One at a time: a new one takes the
 * place of the last. Approve writes it through the same writes the windows
 * used; then one done line "Saved" with Undo. A section that moved since the
 * row was made puts it out of date: Look again builds it from what is true.
 */

/** Where each listed section was when the row was made. */
type Basis = ReadonlyMap<string, string | null>

const basisOf = (sections: readonly Section[]): Basis =>
  new Map(sections.map((s) => [s.id, s.pipelineId]))

/** What a done row left: its line, and Undo while it can be undone. */
interface Done {
  line: string
  undo?: () => Promise<void>
  saved: boolean
}

/** Why a write failed, in a person's words. */
function reasonOf(error: unknown, w: ReturnType<typeof useWords>): string {
  if (error instanceof WriteError) {
    const words = messageWords(error, w)
    return error.detail ? `${words} ${error.detail}` : words
  }
  return error instanceof Error ? error.message : "Couldn't save."
}

const FIELDS = ["Name", "Owner", "Operator"] as const

/** A pipeline's own value for a field, as it opens. */
function pipelineValue(pipeline: Network["pipelines"][number], field: string) {
  if (field === "Name") return pipeline.name ?? ""
  return (
    pipeline.claims.find((c) => c.attribute === field && c.value)?.value ?? ""
  )
}

/**
 * The waiting row for the change in hand, or the done line the last one
 * left. Mounted at the foot of the Agent's thread.
 */
export function StudioWaitingRows() {
  const editing = useStudio((s) => s.editing)
  const [done, setDone] = useState<{ for: Editing; done: Done } | null>(null)
  if (editing)
    return (
      <EditingRow
        key={JSON.stringify(editing)}
        editing={editing}
        onDone={(d) => setDone({ for: editing, done: d })}
      />
    )
  if (!done) return null
  return <DoneRow done={done.done} />
}

function DoneRow({ done }: { done: Done }) {
  const [undoing, setUndoing] = useState(false)
  const [undone, setUndone] = useState<string | null>(null)
  if (undone !== null) return <DoneLine sentence={undone} />
  return (
    <DoneLine
      sentence={done.line}
      word={
        done.saved ? (
          done.undo && !undoing ? (
            <span className="flex gap-3">
              <DoneMark tone="saved">Saved</DoneMark>
              <DoneAction
                onClick={() => {
                  setUndoing(true)
                  done.undo?.().then(
                    () => setUndone(`Undone: ${done.line}`),
                    (error: unknown) =>
                      setUndone(
                        `Not undone. ${error instanceof Error ? error.message : ""}`.trim()
                      )
                  )
                }}
              >
                Undo
              </DoneAction>
            </span>
          ) : (
            <DoneMark tone="saved">Saved</DoneMark>
          )
        ) : undefined
      }
    />
  )
}

function EditingRow({
  editing,
  onDone,
}: {
  editing: Editing
  onDone: (done: Done) => void
}) {
  const w = useWords()
  const { network, sectionById, undoable } = useStudioData()
  const saveEdits = useSaveSectionEdits()
  const edit = useStudio((s) => s.edit)
  const key = useRef(actionKey())
  const [state, setState] = useState<"waiting" | "saving" | "failed">("waiting")
  const [reason, setReason] = useState<string>()
  const [choice, setChoice] = useState<string | null>(null)
  const [fields, setFields] = useState<Record<string, string>>(
    "prefill" in editing && editing.prefill ? { ...editing.prefill } : {}
  )

  const ids = "sectionIds" in editing ? editing.sectionIds : []
  const sections = ids.flatMap((id) => sectionById.get(id) ?? [])
  const [basis, setBasis] = useState<Basis>(() => basisOf(sections))
  const moved = sections.find(
    (s) => basis.has(s.id) && basis.get(s.id) !== s.pipelineId
  )
  const count = plural(sections.length, "section")
  const nameOf = (id: string | null) => {
    const found = network.pipelines.find((p) => p.id === id)
    return found ? pipelineLabel(found) : `the ${w.line}`
  }
  const codes = sections.map((s) => s.code).join(", ")
  const close = () => edit(null)

  const write = async (run: () => Promise<Done>) => {
    setState("saving")
    try {
      const result = await run()
      onDone(result)
      close()
    } catch (error) {
      setReason(reasonOf(error, w))
      setState("failed")
    }
  }
  const refuse = () => {
    onDone({ line: "Not saved. Nothing was changed.", saved: false })
    close()
  }
  const place = (made: Change, line: string) =>
    write(async () => ({
      line,
      undo: (await undoable(made, key.current)).undo,
      saved: true,
    }))

  const common = {
    state: moved ? ("out-of-date" as const) : state,
    reason: reason
      ? `Couldn't save. Nothing was changed. ${reason}`
      : undefined,
    refuse: "Decline",
    onRefuse: refuse,
    refuseDisabled: state === "saving",
    onLookAgain: () => {
      setBasis(basisOf(sections))
      key.current = actionKey()
    },
  }

  if (editing.kind === "make")
    return (
      <WaitingRow
        {...common}
        title={`Make a ${w.line} from ${count}`}
        detail={
          moved
            ? `${sectionLabel(moved)} was moved since. Nothing was changed.`
            : codes
        }
        action="Approve"
        onAction={() =>
          void place(
            {
              kind: "place",
              sectionIds: sections.map((s) => s.id),
              target: { kind: "new" },
            },
            `Made a ${w.line} of ${count}.`
          )
        }
      />
    )

  if (editing.kind === "move") {
    const placed = sections.some((s) => s.pipelineId !== null)
    const allIn = sections.every(
      (s) => s.pipelineId === sections[0]?.pipelineId
    )
      ? (sections[0]?.pipelineId ?? null)
      : null
    if (editing.removing)
      return (
        <WaitingRow
          {...common}
          title={`Remove ${count} from ${nameOf(allIn)}`}
          detail={moved ? `${sectionLabel(moved)} was moved since.` : codes}
          action="Approve"
          onAction={() =>
            void place(
              {
                kind: "place",
                sectionIds: sections.map((s) => s.id),
                target: { kind: "none" },
              },
              `${count} in no ${w.line} now.`
            )
          }
        />
      )
    const verb = placed ? "Move" : "Add"
    const choices = network.pipelines.filter((p) => p.id !== allIn)
    return (
      <WaitingRow
        {...common}
        title={`${verb} ${count} to ${choice ? nameOf(choice) : `a ${w.line}`}`}
        detail={moved ? `${sectionLabel(moved)} was moved since.` : codes}
        action="Approve"
        actionDisabled={choice === null}
        onAction={() => {
          if (!choice) return
          void place(
            {
              kind: "place",
              sectionIds: sections.map((s) => s.id),
              target: { kind: "pipeline", pipelineId: choice },
            },
            `${count} in ${nameOf(choice)} now.`
          )
        }}
      >
        <Select
          items={choices.map((p) => ({ value: p.id, label: pipelineLabel(p) }))}
          value={choice ?? undefined}
          onValueChange={(value) => {
            key.current = actionKey()
            setChoice(value ?? null)
          }}
        >
          <SelectTrigger aria-label={`Choose a ${w.line}`} className="w-full">
            <SelectValue placeholder={`Choose a ${w.line}`} />
          </SelectTrigger>
          <SelectContent className="max-h-64">
            <SelectGroup>
              {choices.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {pipelineLabel(p)}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </WaitingRow>
    )
  }

  if (editing.kind === "edit-pipeline") {
    const pipeline = network.pipelines.find((p) => p.id === editing.pipelineId)
    if (!pipeline) return null
    const current = (field: string) =>
      fields[field] ?? pipelineValue(pipeline, field)
    const changed = FIELDS.filter((field) => {
      const text = current(field).trim()
      return text !== "" && text !== pipelineValue(pipeline, field).trim()
    })
    const errors = new Map<string, string>(
      FIELDS.flatMap((field) => {
        const error = pipelineTypedError(field, current(field))
        return error ? [[field, error] as const] : []
      })
    )
    const edits = changed.map((field) => ({
      field,
      attribute: field,
      value: current(field).trim(),
    }))
    return (
      <WaitingRow
        {...common}
        title={`Edit ${pipelineLabel(pipeline)}`}
        detail={
          edits.length > 0
            ? `Will set ${listWords(edits.map((e) => `${e.attribute} to ${e.value}`))}`
            : "Change a value to save it."
        }
        action="Approve"
        actionDisabled={changed.length === 0 || errors.size > 0}
        onAction={() =>
          void place(
            {
              kind: "edit-pipeline",
              pipelineId: pipeline.id,
              edits: edits.map(({ attribute, value }) => ({
                attribute,
                value,
              })),
              note: "",
            },
            `Updated ${listWords([...changed])} on ${pipelineLabel(pipeline)}.`
          )
        }
      >
        <Fields
          names={[...FIELDS]}
          value={current}
          mixed={() => false}
          error={(field) => errors.get(field)}
          onChange={(field, value) => {
            key.current = actionKey()
            setFields((prev) => ({ ...prev, [field]: value }))
          }}
        />
      </WaitingRow>
    )
  }

  // Edit selected: one field per fact the sections can take.
  const attributes = editableAttributes(sections).filter(
    (attribute) => factEditKind(attribute).type !== "word"
  )
  const valuesOf = (attribute: string) =>
    new Set(
      sections.map(
        (s) => s.values.find((v) => v.attribute === attribute)?.value ?? null
      )
    )
  const opening = (attribute: string) => {
    const values = valuesOf(attribute)
    return values.size === 1 ? ([...values][0] ?? "") : ""
  }
  const current = (attribute: string) => fields[attribute] ?? opening(attribute)
  const changed = attributes.filter(
    (attribute) =>
      attribute in fields && fields[attribute] !== opening(attribute)
  )
  const errors = new Map(
    changed.flatMap((attribute) => {
      const error = typedError(attribute, current(attribute))
      return error ? [[attribute, error] as const] : []
    })
  )
  return (
    <WaitingRow
      {...common}
      title={
        sections.length === 1
          ? `Edit ${sectionLabel(sections[0])}`
          : `Edit ${count}`
      }
      detail={
        moved
          ? `${sectionLabel(moved)} was moved since.`
          : changed.length > 0
            ? `Will update ${listWords(changed)} on ${count}`
            : "Change a value to save it."
      }
      action="Approve"
      actionDisabled={changed.length === 0 || errors.size > 0}
      onAction={() => {
        const edits: SectionEdit[] = changed.map((attribute) => {
          const text = current(attribute).trim()
          return { attribute, value: text === "" ? null : text }
        })
        void write(async () => {
          const { undo, replaced } = await saveEdits(
            sections.map((s) => s.id),
            edits,
            "",
            key.current
          )
          return {
            line: savedWords(
              `Updated ${listWords(changed)} on ${count}.`,
              replaced
            ),
            undo,
            saved: true,
          }
        })
      }}
    >
      <Fields
        names={attributes}
        value={current}
        mixed={(attribute) =>
          !(attribute in fields) && valuesOf(attribute).size > 1
        }
        error={(attribute) => errors.get(attribute)}
        onChange={(attribute, value) => {
          key.current = actionKey()
          setFields((prev) => ({ ...prev, [attribute]: value }))
        }}
      />
    </WaitingRow>
  )
}

/** The form inside a row: one labelled field a fact, its rule under it. */
function Fields({
  names,
  value,
  mixed,
  error,
  onChange,
}: {
  names: readonly string[]
  value: (name: string) => string
  /** The sections hold different values: the field says so, empty. */
  mixed: (name: string) => boolean
  error: (name: string) => string | undefined
  onChange: (name: string, value: string) => void
}) {
  return (
    <div className="flex flex-col gap-1.5 pr-1.5">
      {names.map((name) => {
        const id = `studio-row-${name.replaceAll(" ", "-")}`
        const why = error(name)
        return (
          <div key={name} className="flex flex-col gap-0.5">
            <div className="flex items-center gap-2">
              <label
                htmlFor={id}
                className="w-24 shrink-0 type-label text-muted-foreground"
              >
                {name}
              </label>
              <Input
                id={id}
                value={value(name)}
                placeholder={mixed(name) ? "Several values" : undefined}
                aria-invalid={why ? true : undefined}
                aria-describedby={why ? `${id}-error` : undefined}
                onChange={(event) => onChange(name, event.target.value)}
              />
            </div>
            {why && (
              <p
                id={`${id}-error`}
                className="pl-26 type-meta text-destructive"
              >
                {why}
              </p>
            )}
          </div>
        )
      })}
    </div>
  )
}
