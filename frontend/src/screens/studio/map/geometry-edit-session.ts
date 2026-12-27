import { create } from "zustand"

import type { Change } from "@/data/changes"
import type { Geometry } from "@/data/schema"
import type { MapScan } from "@/data/scans"

import {
  changedSections,
  comeApart,
  movedSections,
  sameLine,
  type GeometryEdit,
  type MovedSection,
} from "./geometry-edit"

/*
 * The geometry edit that is open: its points, the map it is drawn over and
 * how its save stands. The map draws it and Details reads it. What is done
 * with it is `use-geometry-edit.ts`.
 */

/** The map the section was traced from. */
export interface TracedMap {
  /** Its scan's name, as the source records it. */
  identifier: string
  /** The year of its edition; null when the source gives none. */
  year: string | null
  tiles: MapScan
}

export interface GeometrySession {
  sectionId: string
  /** The points and the steps taken. */
  edit: GeometryEdit
  /** The same while a point is dragged; null while none is. */
  dragged: GeometryEdit | null
  map: TracedMap
  /** The map could not be shown: nothing to follow, so nothing to save. */
  mapFailed: boolean
  /** Goes up with each try to show the map. */
  mapTry: number
  /** The claim each line in `saved` is, for a save to replace. */
  claimIds: ReadonlyMap<string, string>
  /** The lines as they are saved now: what the grey line shows. */
  saved: ReadonlyMap<string, Geometry>
  /**
   * The sections a save from this edit wrote, or may have: put right by the
   * next one, moved back or not.
   */
  written: ReadonlySet<string>
  saving: boolean
  /** A save that got no answer: it may have been made. */
  unanswered: {
    change: Extract<Change, { kind: "move-lines" }>
    key: string
  } | null
  /** Someone else's lines are saved and have not been read yet. */
  behind: boolean
}

interface GeometrySessionState {
  session: GeometrySession | null
  /** The line at the top of the map; `nonce` tells one from the same again. */
  note: { words: string; nonce: number } | null
  /** The point to give the focus to. */
  focus: { part: number; index: number; nonce: number } | null
}

export const useGeometrySession = create<GeometrySessionState>(() => ({
  session: null,
  note: null,
  focus: null,
}))

/** The edit as it is drawn: with the point being dragged where it is now. */
export const shownEdit = (s: GeometrySession) => s.dragged ?? s.edit

/**
 * The sections a save would write: moved in this edit or written by it, and
 * not saved as they are now.
 */
export function sectionsToSave(
  { sectionId, saved, written }: GeometrySession,
  edit: GeometryEdit
): MovedSection[] {
  const moved = new Set([...written, ...changedSections(edit).map((m) => m.id)])
  // Where someone else moved a shared point, what is joined there goes with it.
  if (moved.has(sectionId))
    comeApart(edit, saved).forEach((id) => moved.add(id))
  return movedSections(edit).filter(({ id, geometry }) => {
    const now = saved.get(id)
    return moved.has(id) && !(now && sameLine(now, geometry))
  })
}

/** Whether Save would do anything, and may. */
export const canSave = (s: GeometrySession) =>
  !s.mapFailed &&
  (s.unanswered !== null || s.behind || sectionsToSave(s, s.edit).length > 0)

/** This section's line as the open edit has it; null when it moves none. */
export function useEditedLine(sectionId: string): Geometry | null {
  const edit = useGeometrySession(({ session }) =>
    session?.edit.moving.some((m) => m.id === sectionId)
      ? shownEdit(session)
      : null
  )
  if (!edit) return null
  return movedSections(edit).find((m) => m.id === sectionId)?.geometry ?? null
}
