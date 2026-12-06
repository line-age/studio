import { use, useEffect } from "react"
import { useShallow } from "zustand/react/shallow"

import { FoundSet, type FoundSetAction } from "@/components/found-set"
import type { ViewChange } from "@/data/agent/answer"
import { hasCriteria, sectionMatches } from "@/data/derive"
import type { Section } from "@/data/schema"

import { filterState } from "../filters"
import { useCriteria, useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import {
  boundsOf,
  fitBounds,
  hiding,
  planSelect,
  saySelect,
  showing,
  type Said,
  type SelectMode,
} from "../view-change"
import { AgentCards } from "./agent-cards"

/*
 * A change to the view the Agent sent, made as a click would make it (Figma
 * section 33; plan 2026-12-06-004). Told to: made once, when the answer
 * arrives in this visit, and said in one line with Undo. Asked: a button
 * under the answer, and nothing moves until it is pressed. Only sections the
 * screen shows are selected; the rest are counted, with "Show them". What was
 * made is recorded in the thread, so the line reads the same after a reload,
 * where it is past: Undo lives in this visit only. Nothing is written to the
 * data, and nothing is made while a window is open.
 */

const HELD = "Not made: a window is open. Close it, then press the button."

const cap = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)

export function AgentFoundSet({ change }: { change: ViewChange }) {
  const cards = use(AgentCards)
  const { sectionById, shows, network } = useStudioData()
  const criteria = useCriteria()
  const filters = useStudio(useShallow(filterState))
  const chatView = useStudio((s) => s.chatView)
  const selection = useStudio((s) => s.selection)
  const pointAtMany = useStudio((s) => s.pointAtMany)
  // What this visit made of it: newer than the thread until it catches up.
  const local = useStudio((s) => s.viewsSaid.get(change.id))
  const said: Said | null = local?.line ? { ...local, line: local.line } : null
  const undone = local?.undone ?? false
  const held = local?.held ?? false
  const hold = () => useStudio.getState().sayView(change.id, { held: true })
  const recorded = cards.outcome(change.id)
  const fresh = cards.fresh?.(change.id) ?? false

  const exists = (id: string) => sectionById.has(id)
  const filtering = hasCriteria(criteria)
  const onScreen = (id: string) => {
    const section = sectionById.get(id)
    return (
      section !== undefined &&
      shows(id) &&
      (!filtering || sectionMatches(section, criteria))
    )
  }
  const sectionsOf = (ids: readonly string[]) =>
    ids.flatMap((id): Section[] => {
      const section = sectionById.get(id)
      return section ? [section] : []
    })
  const whatHides = (ids: readonly string[]) =>
    hiding(sectionsOf(ids), filters, criteria, shows)

  const done = (words: Said) => {
    useStudio.getState().sayView(change.id, words)
    void cards.report?.(
      change.id,
      "done",
      [words.line, words.note].filter(Boolean).join(" ")
    )
  }

  /** Take a found set to the selection, on the screen as it is now. */
  const select = (
    mode: SelectMode,
    ids: readonly string[],
    rule: string,
    showAll = false
  ) => {
    const state = useStudio.getState()
    if (state.editing !== null) return hold()
    const planned = planSelect(
      mode,
      ids,
      state.selection,
      exists,
      showAll ? exists : onScreen
    )
    const by = whatHides(
      showAll ? ids.filter((id) => !onScreen(id)) : planned.hidden
    )
    if (planned.next !== null)
      state.applyChatView({
        id: change.id,
        select: planned.next,
        rule,
        hidden: planned.hidden,
        ...(showAll && { show: showing(by) }),
        fit: boundsOf(planned.next, sectionById),
      })
    done(saySelect(mode, rule, planned, by, change.cut_short))
  }

  /** Move the map where the change says. */
  const move = (fit: NonNullable<ViewChange["fit"]>) => {
    const state = useStudio.getState()
    if (state.editing !== null) return hold()
    const bounds = fitBounds(fit, sectionById, state.selection, (pipelineId) =>
      network.sections
        .filter((section) => section.pipelineId === pipelineId)
        .map((section) => section.id)
    )
    if (bounds === null) {
      return done({
        line: fit.selection
          ? "Nothing is selected to move the map to."
          : "That is not in the data on screen, so the map stays.",
      })
    }
    state.applyChatView({ id: change.id, fit: bounds, follow: true })
    done({
      line: `Moved the map to ${
        fit.place ?? (fit.selection ? "the selection" : "what is attached")
      }.`,
    })
  }

  const make = () =>
    change.select
      ? select(change.select, change.section_ids, change.rule)
      : change.fit && move(change.fit)

  // Told to: made once, by the visit the answer arrived in. A reload, or
  // another tab, never makes it again.
  useEffect(() => {
    if (!change.told || !fresh || recorded) return
    if (useStudio.getState().viewsSaid.has(change.id)) return
    make()
    // Only the answer arriving makes it; the screen changing later does not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [change.id, change.told, fresh])

  const point = (ids: readonly string[]) => (on: boolean) =>
    pointAtMany(on ? ids : null)

  if (undone || recorded?.state === "undone")
    return <FoundSet line={said?.line ?? recorded?.detail} state="undone" />

  const mine = chatView?.id === change.id ? chatView : null
  const current =
    mine !== null && (mine.selection === null || mine.selection === selection)
  const made = said ?? (recorded?.detail ? { line: recorded.detail } : null)

  if (made && (mine || !partsToOffer(change))) {
    const actions: FoundSetAction[] = current
      ? [
          ...(mine.hidden.length > 0
            ? [
                {
                  label: "Show them",
                  onPress: () =>
                    select(
                      change.select === "add" ? "add" : "replace",
                      change.section_ids,
                      change.rule,
                      true
                    ),
                },
              ]
            : []),
          {
            label: "Undo",
            onPress: () => {
              useStudio.getState().undoChatView()
              useStudio.getState().sayView(change.id, { ...made, undone: true })
              void cards.report?.(change.id, "undone", made.line)
            },
          },
        ]
      : []
    return (
      <FoundSet
        line={made.line}
        note={made.note}
        actions={actions}
        state={current ? "current" : "past"}
      />
    )
  }

  // Not made yet (asked, or told while it could not be): the ways to make it.
  const visible = change.section_ids.filter(onScreen)
  const hidden = change.section_ids.filter((id) => exists(id) && !onScreen(id))
  const by = whatHides(hidden)
  const waiting = saySelect(
    "replace",
    change.rule,
    planSelect("replace", change.section_ids, new Set(), exists, onScreen),
    by
  )
  const actions: FoundSetAction[] = change.fit
    ? [{ label: "Move the map", onPress: () => move(change.fit!) }]
    : [
        ...(visible.length > 0
          ? [
              {
                label: `Select these ${visible.length}`,
                onPress: () =>
                  select(
                    change.select ?? "replace",
                    change.section_ids,
                    change.rule
                  ),
                onPoint: point(visible),
              },
            ]
          : []),
        ...(hidden.length > 0 && visible.length === 0
          ? [
              {
                label: "Show them",
                onPress: () =>
                  select("replace", change.section_ids, change.rule, true),
              },
            ]
          : []),
        // Nothing found by the rules together: each rule alone (R14).
        ...change.parts.flatMap((part) => {
          const ids = part.section_ids.filter(onScreen)
          return ids.length > 0
            ? [
                {
                  label: `${cap(part.words)}: select ${ids.length}`,
                  onPress: () =>
                    select("replace", part.section_ids, part.words),
                  onPoint: point(ids),
                },
              ]
            : []
        }),
      ]
  return (
    <FoundSet
      line={
        held
          ? HELD
          : made
            ? made.line
            : visible.length === 0 &&
                !change.fit &&
                change.section_ids.length > 0
              ? waiting.line
              : undefined
      }
      note={visible.length > 0 && hidden.length > 0 ? waiting.note : made?.note}
      actions={actions}
    />
  )
}

/** Nothing was found by several rules together: each alone can be selected. */
function partsToOffer(change: ViewChange): boolean {
  return change.section_ids.length === 0 && change.parts.length > 0
}
