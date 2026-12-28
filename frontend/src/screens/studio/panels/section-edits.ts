import {
  applySectionEdits,
  BUILD_DATE_ATTRIBUTE,
  listWords,
  type SectionEdit,
} from "@/data/derive"
import {
  ensureDetails,
  useDetailLookup,
  type DetailLookup,
} from "@/data/detail-store"
import { allowsSeveral, entriesOf } from "@/data/facts"
import { dataSource } from "@/data/load-network"
import type { Network, Section } from "@/data/schema"
import { attributeStoreKey } from "@/data/store/to-network"
import { wordsFor } from "@/data/edit-rules"
import { reviewClaim } from "@/data/store/write"
import {
  correctOnStore,
  saveEditsToStore,
  writableOnStore,
} from "@/data/store/write-edits"

import { useStudioData, useUpdateNetwork } from "../studio-data"

/** A value an edit replaced: the old one is kept, tied to the new. */
interface Replaced {
  attribute: string
  from: string
  to: string
}

/** What a save did: an Undo when it only added, and what it replaced. */
interface SaveResult {
  undo?: () => Promise<void>
  replaced: Replaced[]
}

/**
 * The one accepted claim an edit of one section replaces (R28): a fact
 * store allows one of at a time, with exactly one accepted value of the
 * section's own. None for Status, where one begins after another and the
 * earlier stays true, for Build date, which is read from it, for a
 * value read from the pipeline or the section's history, or with two values
 * or none: those edits add, as before.
 */
export function claimToReplace(
  section: Section,
  attribute: string,
  details: DetailLookup
): { id?: string; value: string } | null {
  const key = attributeStoreKey(attribute)
  if (
    attribute === BUILD_DATE_ATTRIBUTE ||
    !key ||
    allowsSeveral(key) ||
    wordsFor(key).length > 0
  )
    return null
  const claim = details(section)?.claims.find((c) => c.attribute === attribute)
  if (!claim || claim.fromPipeline) return null
  const own = entriesOf(claim).filter(
    (e) => e.state === "accepted" && !e.inheritedFrom && !e.fromPipeline
  )
  return own.length === 1 ? { id: own[0].id, value: own[0].value } : null
}

/**
 * What an in-place edit of a section's fact opens with. A fact that holds
 * several values at once (owners) is added to, never replaced, so its editor
 * opens empty for one more: never the values joined, which would be saved
 * back as one new value.
 */
export function editStart(attribute: string, shown: string | null): string {
  const key = attributeStoreKey(attribute)
  return key && allowsSeveral(key) ? "" : (shown ?? "")
}

/**
 * Saves an Edit: on store data, writes the edits store can keep first, then
 * only on success applies the edit to what is on screen; on fixture data
 * (no store to write to) the edit is kept in this browser only. An edit of
 * one section's fact with exactly one accepted value replaces it (store's
 * correction; R28): that cannot be undone, so no Undo is offered, and the
 * earlier value is kept. Any other edit adds a value, as before. Store has
 * no way to clear a claim it holds, so clearing one is refused rather than
 * silently kept local only.
 */
export function useSaveSectionEdits(): (
  sectionIds: readonly string[],
  edits: readonly SectionEdit[],
  note: string,
  /** The action's key: sent again with it, the same edit makes nothing new. */
  key?: string
) => Promise<SaveResult> {
  const updateNetwork = useUpdateNetwork()
  const { reload, sectionById } = useStudioData()
  const details = useDetailLookup()
  return async (sectionIds, edits, note, key) => {
    const only =
      sectionIds.length === 1 ? sectionById.get(sectionIds[0]) : undefined
    // On store a row edited in the table may never have had its claims read:
    // read them now (current ones only), or the edit would add a second
    // value where it should replace the one there.
    const lookup =
      only && dataSource() === "store"
        ? await ensureDetails([only.id], 5000, true)
        : details
    const replacing = (edit: SectionEdit) =>
      only && edit.value !== null
        ? claimToReplace(only, edit.attribute, lookup)
        : null
    const replaced: Replaced[] = edits.flatMap((edit) => {
      const old = replacing(edit)
      const to = edit.value
      return old && to !== null && old.value !== to
        ? [{ attribute: edit.attribute, from: old.value, to }]
        : []
    })
    if (dataSource() === "store") {
      const cleared = edits.filter(
        (edit) => edit.value === null && writableOnStore(edit.attribute)
      )
      if (cleared.length > 0) {
        throw new Error(
          `Studio cannot clear ${listWords(cleared.map((edit) => edit.attribute))} yet.`
        )
      }
      const corrections = edits.flatMap((edit) => {
        const old = replacing(edit)
        const value = edit.value
        return old?.id &&
          only &&
          value !== null &&
          writableOnStore(edit.attribute)
          ? [
              {
                edit,
                attribute: edit.attribute,
                value,
                id: old.id,
                sectionId: only.id,
              },
            ]
          : []
      })
      for (const { attribute, value, id, sectionId } of corrections) {
        await correctOnStore(id, { sectionId, attribute, value }, note, key)
      }
      const corrected = new Set<SectionEdit>(corrections.map((c) => c.edit))
      const claimIds = await saveEditsToStore(
        edits
          .filter(
            (edit): edit is SectionEdit & { value: string } =>
              edit.value !== null && !corrected.has(edit)
          )
          .flatMap((edit) =>
            sectionIds.map((sectionId) => ({
              sectionId,
              attribute: edit.attribute,
              value: edit.value,
              ...(edit.valid ? { valid: edit.valid } : {}),
            }))
          ),
        note,
        key
      )
      // Store said yes: read it again, so what shows is what it holds.
      await reload()
      // Undo takes added claims back, each rejected; a correction stays.
      return {
        replaced: corrections.length > 0 ? replaced : [],
        ...(claimIds.length > 0 && corrections.length === 0
          ? {
              undo: async () => {
                for (const id of claimIds) await reviewClaim(id, "reject")
                await reload()
              },
            }
          : {}),
      }
    }
    let previous: Network | undefined
    updateNetwork((network) => {
      previous = network
      return applySectionEdits(network, sectionIds, edits, note)
    })
    return {
      replaced,
      ...(replaced.length === 0
        ? {
            undo: async () => {
              const before = previous
              if (before) updateNetwork(() => before)
            },
          }
        : {}),
    }
  }
}

/** The toast after a save: what changed, and what an edit replaced. */
export function savedWords(changed: string, replaced: readonly Replaced[]) {
  if (replaced.length === 0) return changed
  return `${replaced
    .map((r) => `Replaced ${r.from} with ${r.to}.`)
    .join(" ")} The earlier value is kept.`
}
