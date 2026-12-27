import { useShallow } from "zustand/react/shallow"

import { FoundSet, type FoundSetAction } from "@/components/found-set"
import type { ViewChange } from "@/data/agent/answer"
import { hasCriteria, sectionMatches } from "@/data/derive"
import { networkKey, wordsOf } from "@/data/network-words"
import type { Section } from "@/data/schema"

import { filterCriteria, filterState } from "../filters"
import { useCriteria, useStudioData } from "../studio-data"
import { ALL_SECTIONS, chatViewStands, useStudio } from "../studio-store"
import {
  boundsOf,
  fitBounds,
  hiding,
  planSelect,
  saySelect,
  showing,
  type SelectMode,
} from "../view-change"
import { AgentFilterSet, useChatFilters } from "./agent-filter-set"
import { AgentLook } from "./agent-look"
import { AgentColour } from "./agent-colour"
import { AgentViewSet } from "./agent-view-set"
import { useMadeOnArrival, useViewChange } from "./use-view-change"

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

/** What a line holds (FoundSet). */
const MAX_ACTIONS = 3

const cap = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)

/**
 * A change for another network than the one on screen (the person switched
 * while the answer came) is never made: it would land on lines it was not
 * asked about. Said in one line; nothing is recorded, as a refused filter
 * records nothing.
 */
export function AgentFoundSet({
  change,
  whole = false,
}: {
  change: ViewChange
  whole?: boolean
}) {
  const { network } = useStudioData()
  const here = networkKey(network)
  if (change.network && change.network !== here)
    return (
      <FoundSet
        // Owner to word: a placeholder until the owner words it (plan
        // 2026-12-14-002, open question 8).
        line={`Not made: this was asked on ${wordsOf({ network: change.network }).name}, and the screen now shows ${wordsOf(network).name}.`}
      />
    )
  return <AgentFoundSetHere change={change} whole={whole} />
}

function AgentFoundSetHere({
  change,
  whole,
}: {
  change: ViewChange
  whole: boolean
}) {
  if (change.colour_by || change.colour_set)
    return <AgentColour change={change} />
  if (change.look) return <AgentLook change={change} look={change.look} />
  if (change.choose || change.group != null || change.style)
    return <AgentViewSet change={change} />
  return change.filter ? (
    <AgentFilters change={change} />
  ) : (
    <AgentSelectSet change={change} whole={whole} />
  )
}

/**
 * Told to filter. A rule no filter says the same as sets nothing: the line
 * says why, and the found set is offered to select instead (R47).
 */
function AgentFilters({ change }: { change: ViewChange }) {
  const { refused } = useChatFilters(change)
  if (change.filter === "clear" || refused === null)
    return <AgentFilterSet change={change} />
  return (
    <>
      <FoundSet line={refused} />
      <AgentSelectSet
        change={{ ...change, told: false, filter: null, select: "replace" }}
      />
    </>
  )
}

function AgentSelectSet({
  change,
  whole = false,
}: {
  change: ViewChange
  whole?: boolean
}) {
  const chat = useChatFilters(change)
  const { made, recorded, fresh, undone, done, undo } = useViewChange(change)
  const { sectionById, shows, network } = useStudioData()
  const asked = useCriteria()
  const filters = useStudio(useShallow(filterState))
  const criteria = whole
    ? {
        ...asked,
        ...filterCriteria({ ...filters, scope: "all" }),
        rows: asked.rows,
      }
    : asked
  const chatView = useStudio((s) => s.chatView)
  const stands = useStudio(chatViewStands)
  const pointAtMany = useStudio((s) => s.pointAtMany)
  const exists = (id: string) => sectionById.has(id)
  const filtering = hasCriteria(criteria)
  const onScreen = (id: string) => {
    const section = sectionById.get(id)
    return (
      section !== undefined &&
      (whole || shows(id)) &&
      (!filtering || sectionMatches(section, criteria))
    )
  }
  const sectionsOf = (ids: readonly string[]) =>
    ids.flatMap((id): Section[] => {
      const section = sectionById.get(id)
      return section ? [section] : []
    })
  const whatHides = (ids: readonly string[]) => {
    const by = hiding(
      sectionsOf(ids),
      filters,
      criteria,
      whole ? () => true : shows
    )
    return by.scope && filters.scope === "all"
      ? { ...by, scope: false, list: true }
      : by
  }

  /** Take a found set to the selection, on the screen as it is now. */
  const select = (
    mode: SelectMode,
    ids: readonly string[],
    rule: string,
    showAll = false
  ) => {
    const state = useStudio.getState()
    // The button that lit the lines may go with the press: put the light out.
    pointAtMany(null)
    const listed =
      (whole || showAll) && ids.some((id) => exists(id) && !shows(id))
    const planned = planSelect(
      mode,
      ids,
      listed && mode === "replace" ? new Set() : state.selection,
      exists,
      showAll ? exists : onScreen
    )
    const by = whatHides(
      showAll ? ids.filter((id) => !onScreen(id)) : planned.hidden
    )
    if (
      planned.next !== null &&
      !state.applyChatView({
        id: change.id,
        select: planned.next,
        rule,
        hidden: planned.hidden,
        ...((showAll || listed) && {
          show: {
            ...(showAll && showing(by)),
            ...(listed && { scope: "all" }),
          },
        }),
        ...(listed && { look: { chosen: ALL_SECTIONS } }),
        fit: boundsOf(planned.next, sectionById),
      })
    )
      return
    done(saySelect(mode, rule, planned, by, change.cut_short))
  }

  /** Move the map where the change says. */
  const move = (fit: NonNullable<ViewChange["fit"]>) => {
    const state = useStudio.getState()
    pointAtMany(null)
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

  useMadeOnArrival(change, fresh, recorded, make)

  const point = (ids: readonly string[]) => (on: boolean) =>
    pointAtMany(on ? ids : null)

  if (undone) return <FoundSet line={made?.line} state="undone" />

  const mine = chatView?.id === change.id ? chatView : null
  const current = mine !== null && stands

  const kept = made?.kept === true && mine === null

  if (made && (mine || !partsToOffer(change))) {
    const showThem: FoundSetAction = {
      label: "Show them",
      onPress: () =>
        select(
          change.select === "add" ? "add" : "replace",
          change.section_ids,
          change.rule,
          true
        ),
    }
    const canShow =
      (change.select === "replace" || change.select === "add") &&
      change.section_ids.some((id) => exists(id) && !onScreen(id))
    const actions: FoundSetAction[] = current
      ? [
          ...(mine.hidden.length > 0 ? [showThem] : []),
          // Every part of the rule has a filter that means the same (R50).
          ...(chat.refused === null && !chat.inForce && change.select
            ? [
                {
                  label: "Filter to these",
                  onPress: () => done(chat.set()),
                },
              ]
            : []),
          {
            label: "Undo",
            onPress: () => undo(made),
          },
        ]
      : kept && canShow
        ? [showThem]
        : []
    return (
      <FoundSet
        line={made.line}
        note={made.note}
        actions={actions}
        state={current || kept ? "current" : "past"}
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
  // Nothing found by the rules together: each rule alone (R14).
  const alone = change.fit
    ? []
    : change.parts.flatMap((part) => {
        const ids = part.section_ids.filter(onScreen)
        return ids.length > 0
          ? [
              {
                label: `${cap(part.words)}: select ${ids.length}`,
                onPress: () => select("replace", part.section_ids, part.words),
                onPoint: point(ids),
              },
            ]
          : []
      })
  const fit = change.fit
  const actions: FoundSetAction[] = fit
    ? [{ label: "Move the map", onPress: () => move(fit) }]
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
        // Asked, not told: the set may be filtered to as well as selected, when
        // every part of the rule has a filter that means the same (R50).
        ...(visible.length > 0 && chat.refused === null && !chat.inForce
          ? [{ label: "Filter to these", onPress: () => done(chat.set()) }]
          : []),
        ...alone,
      ]
  // A line holds three buttons: the rules past them are said, not dropped.
  const left = Math.max(0, actions.length - MAX_ACTIONS)
  const more =
    left > 0
      ? `${left === 1 ? "1 more rule finds" : `${left} more rules find`} sections alone: ask for ${left === 1 ? "it" : "one"} by name.`
      : undefined
  return (
    <FoundSet
      line={
        made
          ? made.line
          : visible.length === 0 && !change.fit && change.section_ids.length > 0
            ? waiting.line
            : undefined
      }
      note={
        [
          visible.length > 0 && hidden.length > 0 ? waiting.note : made?.note,
          more,
        ]
          .filter(Boolean)
          .join(" ") || undefined
      }
      actions={actions.slice(0, MAX_ACTIONS)}
    />
  )
}

/** Nothing was found by several rules together: each alone can be selected. */
function partsToOffer(change: ViewChange): boolean {
  return change.section_ids.length === 0 && change.parts.length > 0
}
