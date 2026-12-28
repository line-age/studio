import {
  appliesTo,
  isTyped,
  readStated,
  readTyped,
  ruleFor,
  wordsFor,
} from "../edit-rules"
import { valueWords } from "../evidence"
import { factLabel, lineFacts } from "../fact-catalogue"
import { attributeStoreKey } from "./to-network"
import {
  claimIdsOf,
  correctClaim,
  idsOf,
  postBundle,
  SYSTEM,
  type Bundle,
  type BundleClaim,
} from "./write"

/*
 * Saving a person's Edit to store, as a bundle, through write.ts like every
 * other write. What can be written, and how typed text becomes a value, is
 * store's own registry (`../edit-rules.ts`): an attribute whose value is
 * typed or picked from store's words (Status, with the period it holds for)
 * and that applies to a section; Geometry is a line, so it is neither. Build date
 * has no claim of its own: a year typed is saved as status "operational"
 * from that year (R8). First seen and Last seen have no claim slot yet.
 */

interface SectionEdit {
  sectionId: string
  attribute: string
  value: string
  /** The period it holds for, as EDTF. */
  valid?: string
}

const STUDIO_SOURCE_REF = "studio-edit-source"

/** A pipeline's own claims a person can type, as Studio names them, and store's key for each. */
export const PIPELINE_KEYS: Readonly<Record<string, string>> =
  Object.fromEntries(
    lineFacts().flatMap((key) => {
      const rule = ruleFor(key)
      return rule && isTyped(rule) ? [[factLabel(key), key]] : []
    })
  )

/**
 * Why typed text cannot be the value of a pipeline's own fact, by the
 * rules, or undefined when it can. Empty is not a mistake: it changes nothing.
 */
export function pipelineTypedError(
  attribute: string,
  text: string
): string | undefined {
  const key = PIPELINE_KEYS[attribute]
  if (!key || text.trim() === "") return undefined
  const read = readTyped(key, text)
  return read.ok ? undefined : read.message
}

/** Whether Edit can write this attribute to store. */
export function writableOnStore(attribute: string): boolean {
  if (attribute === BUILD_DATE) return true
  const key = attributeStoreKey(attribute)
  const rule = key ? ruleFor(key) : undefined
  return (
    !!rule &&
    !!key &&
    (isTyped(rule) || wordsFor(key).length > 0) &&
    appliesTo(rule, { kind: "section" })
  )
}

/** Only the edits Edit can write to store. */
export function persistableEdits(edits: readonly SectionEdit[]): SectionEdit[] {
  return edits.filter((edit) => writableOnStore(edit.attribute))
}

/**
 * Why typed text cannot be an attribute's value, by store's rules, or
 * undefined when it can (or when store keeps no claim for the attribute).
 */
export function typedError(
  attribute: string,
  text: string
): string | undefined {
  const key = attributeStoreKey(attribute)
  const rule = key ? ruleFor(key) : undefined
  if (!key || !rule || text.trim() === "") return undefined
  const words = wordsFor(key)
  if (words.length > 0)
    return words.includes(text)
      ? undefined
      : `Pick one of: ${words.map((word) => valueWords(attribute, word)).join(", ")}.`
  if (!isTyped(rule)) return undefined
  const read = readTyped(key, text)
  return read.ok ? undefined : read.message
}

const BUILD_DATE = "Build date"

/** One claim a person types, on any feature: store's key and the text. */
interface FeatureEdit {
  /** The period it holds for, as EDTF; with it the value is store's word as given. */
  valid?: string
  /** A feature's id, or a ref to one made in the same bundle. */
  feature: string
  /** Store's attribute key. */
  key: string
  /** The attribute as Studio names it, for the words of a mistake. */
  label: string
  value: string
}

/**
 * The part of a bundle that writes a person's typed values: a shared "Studio
 * edit" source (idempotent: the same external key every time), one citation
 * per claim carrying the edit's note, and one claim per edit. A value the
 * rules refuse is an error, never skipped. With the action's `key` every new
 * citation and claim gets an external key from it, so the same press sent
 * twice (a retry, a second tab) makes nothing twice.
 */
export function editsBundle(
  edits: readonly FeatureEdit[],
  note: string,
  key?: string
): Required<Pick<Bundle, "sources" | "citations" | "claims">> {
  const citations: NonNullable<Bundle["citations"]> = []
  const claims: BundleClaim[] = []

  edits.forEach((edit, index) => {
    const citationRef = `citation-${index}`
    const keyed = (what: string) =>
      key
        ? {
            external_key: {
              system: SYSTEM,
              key: `${key}:${what}:${edit.feature}:${edit.key}`,
            },
          }
        : {}
    citations.push({
      ref: citationRef,
      source: STUDIO_SOURCE_REF,
      ...(note.trim() ? { quote: note.trim() } : {}),
      ...keyed("citation"),
    })
    const base = {
      ref: `claim-${index}`,
      ...keyed("claim"),
      feature: edit.feature,
      attribute: edit.key,
      citations: [{ citation: citationRef, role: "confirms" }],
    }
    if (edit.valid !== undefined) {
      // A status from a typed year: store's own word, not typed text.
      claims.push({ ...base, value_text: edit.value, valid_edtf: edit.valid })
      return
    }
    const read = readStated(edit.key, edit.value)
    if (!read.ok) {
      throw new Error(
        `${edit.label} "${edit.value}": ${read.message} Nothing was changed.`
      )
    }
    claims.push({ ...base, ...read.value })
  })

  return {
    sources: [
      {
        ref: STUDIO_SOURCE_REF,
        kind: "dataset",
        title: "Studio edit",
        external_key: { system: "studio", key: STUDIO_SOURCE_REF },
      },
    ],
    citations,
    claims,
  }
}

/**
 * Writes the edits store can keep as one bundle (`editsBundle`). No `status`
 * is asked for: store decides candidate or accepted by who Studio's token
 * speaks for (see AGENTS.md on what that means today). Resolves with the
 * ids of the claims written, for an Undo that rejects them.
 */
export async function saveEditsToStore(
  edits: readonly SectionEdit[],
  note: string,
  key?: string
): Promise<string[]> {
  const writable = persistableEdits(edits)
  if (writable.length === 0) return []
  const answer = await postBundle(
    editsBundle(
      writable.map((edit) => {
        if (edit.attribute === BUILD_DATE) {
          const year = edit.value.match(/\d{4}/)?.[0]
          if (!year) {
            throw new Error(
              `Build date "${edit.value}": give a year. Nothing was changed.`
            )
          }
          return {
            feature: edit.sectionId,
            key: "status",
            label: edit.attribute,
            value: "operational",
            valid: year,
          }
        }
        // persistableEdits keeps only the facts store has a key for.
        const key = attributeStoreKey(edit.attribute)
        if (key === null) {
          throw new Error(
            `${edit.attribute} cannot be saved yet. Nothing was changed.`
          )
        }
        return {
          feature: edit.sectionId,
          key,
          label: edit.attribute,
          value: edit.value,
          ...(edit.valid ? { valid: edit.valid } : {}),
        }
      }),
      note,
      key
    )
  )
  return claimIdsOf(answer)
}

/**
 * Replaces one accepted claim with a person's typed value (R28): a "Studio
 * edit" citation is written first, then store's correction points the new
 * claim at it. The old claim is kept, rejected and tied to the new one.
 * Resolves with the new claim's id.
 */
export async function correctOnStore(
  claimId: string,
  edit: SectionEdit,
  note: string,
  key?: string
): Promise<string | null> {
  const storeKey = attributeStoreKey(edit.attribute)
  const read = storeKey ? readTyped(storeKey, edit.value) : null
  if (!read || !read.ok) {
    throw new Error(
      `${edit.attribute} "${edit.value}": ${read?.message ?? "not typed."} Nothing was changed.`
    )
  }
  const { sources, citations } = editsBundle([], note)
  const citation = {
    ref: "citation-0",
    source: STUDIO_SOURCE_REF,
    ...(note.trim() ? { quote: note.trim() } : {}),
    ...(key
      ? {
          external_key: {
            system: SYSTEM,
            key: `${key}:correct:${claimId}`,
          },
        }
      : {}),
  }
  const answer = await postBundle({
    sources,
    citations: [...citations, citation],
  })
  const citationId = idsOf(answer)["citation-0"]
  if (citationId == null) {
    throw new Error("Couldn't save. Nothing was changed.")
  }
  return correctClaim(
    claimId,
    {
      ...read.value,
      citations: [{ citation: String(citationId), role: "confirms" }],
    },
    note.trim() || undefined
  )
}
