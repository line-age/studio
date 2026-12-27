import { useEffect, useEffectEvent, useRef } from "react"
import type { RefObject } from "react"
import type { MapMouseEvent, MapRef } from "react-map-gl/mapbox"
import { toast } from "sonner"

import { toastDone, toastFailed, toastKept } from "@/components/toast"
import type { Change } from "@/data/changes"
import { geometryBounds, plural } from "@/data/derive"
import { ensureDetails, rereadDetails } from "@/data/detail-store"
import { loadScans } from "@/data/scans"
import type { Network, Position } from "@/data/schema"
import {
  actionKey,
  NOT_SAVED,
  reasonWords,
  WriteError,
} from "@/data/store/write"
import { isTyping } from "@/lib/typing"

import { useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import { useWords } from "../words-context"
import {
  addPoint,
  joinedAt,
  joinedTo,
  keptBecause,
  movePoint,
  openGeometryEdit,
  pixelsInDegrees,
  placeOnLine,
  redo,
  removePoint,
  samePoint,
  snapEnd,
  undo,
  type GeometryEdit,
  type KeptBecause,
  type PointRef,
} from "./geometry-edit"
import {
  sectionsToSave,
  useGeometrySession,
  type GeometrySession,
} from "./geometry-edit-session"
import { mapOf, tracedLine, type TracedLine } from "./traced-map"

/** How near, in pixels, a dragged end takes the end or line it is close to. */
const SNAP = 8
/** How near the edited line, in pixels, a click is on it. */
const ON_LINE = 8
/** A press that moves less than this, in pixels, is not a drag. */
const DRAG_STARTS = 3
/** Arrow presses this close together, in ms, are one step for Undo. */
const NUDGES_JOIN = 1000
/** How long the line at the top of the map stays, in ms. */
const NOTE_STAYS = 5000
/** How long the sections' details may take to read, in ms. */
const DETAILS_WAIT = 10_000

const REFUSED = "Save or cancel first"
const NOT_READ = "Could not read the sections joined to it."

const WHY_KEPT: Record<KeptBecause, string> = {
  "section-joined": "Another section joins here, so this point stays",
  "part-joined": "Another part of this section joins here, so this point stays",
  "two-points": "A line has at least two points, so this one stays",
}

/** A dot pressed: a point, or the place between two for a new one. */
type Handle =
  { kind: "point"; at: PointRef } | { kind: "midpoint"; after: PointRef }

export type Arrow = "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight"

const STEP: Record<Arrow, readonly [number, number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
}

const { setState, getState } = useGeometrySession
const open = () => getState().session

/** Changes the open session; nothing when it was closed meanwhile. */
const patch = (change: Partial<GeometrySession>) =>
  setState((s) => (s.session ? { session: { ...s.session, ...change } } : s))

let nonce = 0
const say = (words: string) => setState({ note: { words, nonce: ++nonce } })
const focusOn = ({ part, index }: PointRef) =>
  setState({ focus: { part, index, nonce: ++nonce } })

/** What moves with a point, and what stays; empty when nothing is joined. */
function joinedWords(edit: GeometryEdit, point: PointRef): string {
  const { moving, staying } = joinedAt(edit, point)
  const moves =
    moving.length === 0
      ? ""
      : `${plural(moving.length, "joined section")} ${moving.length === 1 ? "moves" : "move"} too`
  if (staying.length === 0) return moves
  const stays = `${moves ? staying.length : plural(staying.length, "joined section")} ${staying.length === 1 ? "stays" : "stay"}, traced from another map`
  return moves ? `${moves}; ${stays}` : stays
}

const close = () => {
  setState({ session: null, note: null, focus: null })
  useStudio.getState().closeGeometryEdit()
}

const claimIdsOf = (lines: ReadonlyMap<string, TracedLine>) =>
  new Map(
    [...lines].flatMap(([id, line]): [string, string][] =>
      line.claimId ? [[id, line.claimId]] : []
    )
  )

/**
 * How large the map is drawn against its own pixels: the interface can be
 * zoomed (`index.css`), and the pointer is told in the window's pixels.
 */
const drawnScale = (map: MapRef) => {
  const canvas = map.getCanvas()
  return canvas.offsetWidth > 0
    ? canvas.getBoundingClientRect().width / canvas.offsetWidth
    : 1
}

/**
 * Editing a section's geometry on the map: its points are dragged onto the
 * printed line of the map it was traced from, and nothing is written until
 * Save. The state itself is in `geometry-edit-session.ts`.
 */
export function useGeometryEdit(
  mapRef: RefObject<MapRef | null>,
  /** Puts away what else is open on the map. */
  onStart: () => void
) {
  const data = useStudioData()
  const words = useWords()
  // A save goes on across several reads of the network: each step needs the
  // one shown by then.
  const latest = useRef(data)
  useEffect(() => {
    latest.current = data
  })
  const on = useGeometrySession((s) => s.session !== null)
  const note = useGeometrySession((s) => s.note)
  const drag = useRef<{
    base: GeometryEdit
    handle: Handle
    /** Where the pointer went down, and the dot's own place, in pixels. */
    from: readonly [number, number]
    dot: readonly [number, number]
    /** `drawnScale`, which cannot change during a drag. */
    scale: number
    said: string
  } | null>(null)
  const nudged = useRef<{
    base: GeometryEdit
    result: GeometryEdit
    at: PointRef
    when: number
  } | null>(null)
  const starting = useRef(false)

  // ---- Opening and closing ----

  /**
   * The current claim of each section's line; null when one could not be
   * read. `fresh`: a network just read, whose details are read again too.
   */
  const readLines = async (ids: readonly string[], fresh?: Network) => {
    const lookup = await (fresh
      ? rereadDetails(ids, DETAILS_WAIT)
      : ensureDetails(ids, DETAILS_WAIT, true))
    const { network, source } = latest.current
    const sections = new Map((fresh ?? network).sections.map((s) => [s.id, s]))
    const lines = new Map<string, TracedLine>()
    for (const id of ids) {
      const section = sections.get(id)
      const detail = section && lookup(section)
      if (!detail) return null
      const line = tracedLine(detail.claims)
      if (line && (line.claimId || source === "fixture")) lines.set(id, line)
    }
    return lines
  }

  const start = async (sectionId: string, fromKeyboard = false) => {
    const { sectionById, network } = latest.current
    const section = sectionById.get(sectionId)
    if (!section || open() || starting.current) return
    starting.current = true
    try {
      const others = network.sections.filter((s) => s.id !== sectionId)
      const joined = joinedTo(section.geometry, others)
      const [scans, lines] = await Promise.all([
        loadScans(),
        readLines([sectionId, ...joined.map((s) => s.id)]),
      ])
      if (!lines) {
        toastFailed("Couldn't start editing.", NOT_READ, () => {
          void start(sectionId, fromKeyboard)
        })
        return
      }
      const map = mapOf(lines.get(sectionId), scans)
      const { selection } = useStudio.getState()
      // The person may have gone on to something else meanwhile.
      if (!map || !selection.has(sectionId)) return
      /** The scan a section was traced from: this one, when it cites it. */
      const scanOf = (id: string) => {
        const cited = lines.get(id)?.scans.map((s) => s.identifier) ?? []
        return cited.includes(map.identifier)
          ? map.identifier
          : (cited[0] ?? null)
      }
      const edit = openGeometryEdit(
        {
          id: sectionId,
          geometry: section.geometry,
          scan: map.identifier,
        },
        others.map((s) => ({
          id: s.id,
          geometry: s.geometry,
          scan: scanOf(s.id),
        }))
      )
      toast.dismiss()
      onStart()
      setState({
        session: {
          sectionId,
          edit,
          dragged: null,
          map,
          mapFailed: false,
          mapTry: 0,
          claimIds: claimIdsOf(lines),
          saved: new Map(edit.moving.map((s) => [s.id, s.geometry])),
          saving: false,
          unanswered: null,
          behind: false,
        },
        note: null,
      })
      const studio = useStudio.getState()
      studio.openGeometryEdit(sectionId)
      studio.setTool("select")
      studio.setAgentPicking(false)
      studio.requestFit(geometryBounds(section.geometry))
      if (fromKeyboard) focusOn({ part: 0, index: 0 })
    } finally {
      starting.current = false
    }
  }

  /** Leaves the edit with nothing written; false when none is open. */
  const cancel = () => {
    const left = open()
    if (!left) return false
    if (left.saving) return true
    drag.current = null
    toast.dismiss()
    close()
    // The save that got no answer may have been made: show what is true.
    if (left.unanswered) void latest.current.reload()
    if (sectionsToSave(left, left.edit).length > 0)
      toastDone("Geometry not changed", () => {
        if (open()) return
        setState({ session: { ...left, dragged: null } })
        useStudio.getState().openGeometryEdit(left.sectionId)
      })
    return true
  }

  // ---- Points ----

  const changeTo = (edit: GeometryEdit) => {
    const s = open()
    if (s && !s.saving && edit !== s.edit) patch({ edit })
  }
  const step = (to: (edit: GeometryEdit) => GeometryEdit) => {
    const s = open()
    if (!s || s.saving || s.dragged) return
    nudged.current = null
    changeTo(to(s.edit))
  }

  /** The edit with the pressed dot at `to`. */
  const withDotAt = (
    { base, handle }: NonNullable<typeof drag.current>,
    to: Position,
    map: MapRef
  ) =>
    handle.kind === "midpoint"
      ? addPoint(base, handle.after, to)
      : movePoint(
          base,
          handle.at,
          snapEnd(base, handle.at, to, pixelsInDegrees(SNAP, map.getZoom()))
        )

  const press = (
    handle: Handle,
    at: Position,
    pointer: { clientX: number; clientY: number }
  ) => {
    const s = open()
    const map = mapRef.current
    if (!s || s.saving || !map) return
    const dot = map.project([at[0], at[1]])
    drag.current = {
      base: s.edit,
      handle,
      from: [pointer.clientX, pointer.clientY],
      dot: [dot.x, dot.y],
      scale: drawnScale(map),
      said: "",
    }
  }

  const follow = useEffectEvent((event: PointerEvent) => {
    const held = drag.current
    const map = mapRef.current
    if (!held || !map) return
    const dx = (event.clientX - held.from[0]) / held.scale
    const dy = (event.clientY - held.from[1]) / held.scale
    if (!open()?.dragged) {
      if (Math.hypot(dx, dy) < DRAG_STARTS) return
      if (held.handle.kind === "point") {
        held.said = joinedWords(held.base, held.handle.at)
        if (held.said) say(held.said)
      }
    }
    const to = map.unproject([held.dot[0] + dx, held.dot[1] + dy])
    patch({ dragged: withDotAt(held, [to.lng, to.lat], map) })
  })

  const release = useEffectEvent(() => {
    const held = drag.current
    drag.current = null
    const dragged = open()?.dragged
    if (!held || !dragged) return
    nudged.current = null
    patch({ edit: dragged, dragged: null })
    // Said again, so it stays a while after the release.
    if (held.said) say(held.said)
    focusOn(
      held.handle.kind === "point"
        ? held.handle.at
        : {
            part: held.handle.after.part,
            index: held.handle.after.index + 1,
          }
    )
  })

  /** Drops what is being dragged; false when nothing is. */
  const dropDrag = () => {
    if (!drag.current) return false
    drag.current = null
    patch({ dragged: null })
    return true
  }

  const nudge = (at: PointRef, arrow: Arrow, far: boolean) => {
    const s = open()
    const map = mapRef.current
    if (!s || s.saving || s.dragged || !map) return
    const n = s.edit.now.sections[0][at.part][at.index]
    const [lng, lat] = s.edit.now.places[n]
    const dot = map.project([lng, lat])
    const pixels = far ? 10 : 1
    const to = map.unproject([
      dot.x + STEP[arrow][0] * pixels,
      dot.y + STEP[arrow][1] * pixels,
    ])
    const last = nudged.current
    const now = performance.now()
    const goesOn =
      last?.result === s.edit &&
      samePoint(last.at, at) &&
      now - last.when < NUDGES_JOIN
    const base = goesOn ? last.base : s.edit
    const result = movePoint(base, at, [to.lng, to.lat])
    nudged.current = { base, result, at, when: now }
    changeTo(result)
    const joined = joinedWords(base, at)
    if (joined && !goesOn) say(joined)
  }

  /**
   * A click on the map while editing: it selects nothing. On the edited line
   * it does nothing; anywhere else it is told how to leave.
   */
  const click = (event: MapMouseEvent) => {
    const s = open()
    const map = mapRef.current
    if (!s || !map) return
    const { lng, lat } = event.lngLat
    const near = placeOnLine(s.edit, [lng, lat]).distance
    if (near > pixelsInDegrees(ON_LINE, map.getZoom())) say(REFUSED)
  }

  const add = (after: PointRef, at: Position) => {
    step((edit) => addPoint(edit, after, at))
    focusOn({ part: after.part, index: after.index + 1 })
  }

  const remove = (at: PointRef) => {
    const s = open()
    if (!s || s.saving) return
    const why = keptBecause(s.edit, at)
    if (why) {
      say(WHY_KEPT[why])
      return
    }
    step((edit) => removePoint(edit, at))
    focusOn({ part: at.part, index: Math.max(0, at.index - 1) })
  }

  // ---- Saving ----

  const failed = (title: string, reason: string) =>
    toastFailed(title, reason, () => void save())

  /**
   * Someone else's lines are saved in place of the ones this edit began
   * from: theirs become the grey lines, and what the next save replaces.
   */
  const readTheirs = async (session: GeometrySession) => {
    const title = "Couldn't save. Someone else changed it."
    const ids = session.edit.moving.map((s) => s.id)
    patch({ unanswered: null, behind: true })
    const network = await latest.current.readAgain()
    const lines = network && (await readLines(ids, network))
    if (!lines) {
      failed(title, "Their line could not be read. Your points are still here.")
      return
    }
    const now = new Map(network.sections.map((s) => [s.id, s.geometry]))
    patch({
      behind: false,
      claimIds: claimIdsOf(lines),
      saved: new Map(
        session.edit.moving.map((s) => [s.id, now.get(s.id) ?? s.geometry])
      ),
    })
    // No Try again: replacing theirs is what Save says it does.
    toastFailed(title, "The grey line is theirs. Save replaces it.")
  }

  /** Sends a change, kept as unanswered until its answer is in. */
  const send = async (
    change: Extract<Change, { kind: "move-lines" }>,
    key: string
  ) => {
    patch({ unanswered: { change, key } })
    await latest.current.change(change, key)
  }

  const save = async () => {
    const s = open()
    if (!s || s.saving || s.dragged || s.mapFailed) return
    toast.dismiss()
    patch({ saving: true })
    try {
      if (s.behind) {
        await readTheirs(s)
        return
      }
      if (s.unanswered) {
        // Sent again as it was: if it was made the first time, nothing is
        // made twice. What was moved since goes after it.
        const { change, key } = s.unanswered
        await send(change, key)
        const network = await latest.current.readAgain()
        const ids = s.edit.moving.map((m) => m.id)
        const lines = network && (await readLines(ids, network))
        if (!lines) {
          failed(NOT_READ, "Your points are still here.")
          return
        }
        patch({
          claimIds: claimIdsOf(lines),
          saved: new Map([
            ...s.saved,
            ...change.moved.map((m) => [m.sectionId, m.geometry] as const),
          ]),
        })
      }
      const current = open()
      if (!current) return
      const moved = sectionsToSave(current, current.edit)
      if (moved.length > 0)
        await send(
          {
            kind: "move-lines",
            moved: moved.map(({ id, geometry }) => {
              const claimId = current.claimIds.get(id)
              return { sectionId: id, geometry, ...(claimId && { claimId }) }
            }),
          },
          actionKey()
        )
      close()
      toastKept("Geometry replaced", "The earlier value is kept in History.")
    } catch (error) {
      const kind = error instanceof WriteError ? error.kind : null
      if (kind === "decided") {
        await readTheirs(s)
      } else if (kind === "unreachable") {
        // Nothing says whether it was made, so nothing is claimed.
        failed(
          "No answer. It may not be saved.",
          "Your points are still here. Save again to be sure."
        )
      } else {
        patch({ unanswered: null })
        failed(
          NOT_SAVED,
          `${kind ? `${reasonWords(kind, words)} ` : ""}Your points are still here.`
        )
      }
    } finally {
      patch({ saving: false })
    }
  }

  // ---- The map it was traced from ----

  /** The map's scan did not load; says so once for each try. */
  const mapDidNotLoad = () => {
    const s = open()
    if (!s || s.mapFailed) return
    patch({ mapFailed: true })
    toastFailed(
      `The ${s.map.year ? `${s.map.year} ` : ""}map couldn't be shown.`,
      "The shape can be saved once it is.",
      () => {
        const now = open()
        if (now) patch({ mapFailed: false, mapTry: now.mapTry + 1 })
      }
    )
  }

  // ---- What reaches the whole window ----

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key.toLowerCase() !== "z" || event.altKey) return
    if (!(event.metaKey || event.ctrlKey)) return
    if (isTyping(event.target)) return
    event.preventDefault()
    step(event.shiftKey ? redo : undo)
  })
  const onBeforeUnload = useEffectEvent((event: BeforeUnloadEvent) => {
    const s = open()
    if (s && (s.unanswered || sectionsToSave(s, s.edit).length > 0))
      event.preventDefault()
  })
  useEffect(() => {
    if (!on) return
    const key = (event: KeyboardEvent) => onKeyDown(event)
    const leave = (event: BeforeUnloadEvent) => onBeforeUnload(event)
    const move = (event: PointerEvent) => follow(event)
    const up = () => release()
    const lost = () => void dropDrag()
    window.addEventListener("keydown", key)
    window.addEventListener("beforeunload", leave)
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
    window.addEventListener("pointercancel", lost)
    return () => {
      window.removeEventListener("keydown", key)
      window.removeEventListener("beforeunload", leave)
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
      window.removeEventListener("pointercancel", lost)
    }
  }, [on])

  // Something tried to leave the edit and was refused (`leavesTheEdit`).
  useEffect(
    () =>
      useStudio.subscribe((s, before) => {
        // It also goes back to 0, when another network is shown.
        if (s.geometryEditRefused > before.geometryEditRefused) say(REFUSED)
      }),
    []
  )
  useEffect(() => {
    if (!note) return
    const timer = setTimeout(() => setState({ note: null }), NOTE_STAYS)
    return () => clearTimeout(timer)
  }, [note])
  // With the map gone there is no bar to save or cancel with.
  useEffect(
    () => () => {
      if (open()) close()
    },
    []
  )

  return {
    on,
    start,
    cancel,
    save,
    undo: () => step(undo),
    redo: () => step(redo),
    click,
    press,
    add,
    nudge,
    remove,
    dropDrag,
    mapDidNotLoad,
    /** Whether a mouse event on the map came from one of the dots. */
    onDot: (event: { originalEvent: Event }) =>
      on &&
      event.originalEvent.target instanceof Element &&
      event.originalEvent.target.closest("[data-point-handle]") !== null,
  }
}

export type GeometryEditActions = ReturnType<typeof useGeometryEdit>
