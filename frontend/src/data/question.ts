import { pipelineLabel, sectionLabel } from "./derive"
import { claimsWith, ownDetail, type DetailLookup } from "./detail"
import { proposedEndsFor } from "./evidence"
import { networkKey } from "./network-words"
import type { QuestionTag } from "./question-tags"
import type { Tag } from "@/lib/tagged-text"
import type { AgentRef, Network, Section } from "./schema"

export type { AgentRef }

/*
 * What a person asks the Agent about, and what the question carries, so the
 * service that will answer needs nothing else from the screen. Pure: no fetch.
 *
 * The service is later work. Its answer must rest only on what store holds,
 * name the claim, citation or link behind each statement, say "Store does not
 * say" where store has nothing, and write nothing.
 */

/** One key per thing, so the same thing is not attached twice. */
export function refKey(ref: AgentRef): string {
  switch (ref.kind) {
    case "claim":
      return `claim:${ref.owner}:${ref.ownerId}:${ref.attribute}:${ref.index ?? 0}`
    case "citation":
      return `citation:${ref.sectionId}:${ref.attribute}:${ref.index}`
    case "proposal":
      return `proposal:${ref.sectionId}:${ref.what}:${ref.key}`
  }
}

/** What the screen says a thing is: a title, and what it belongs to. */
export function refWords(
  ref: AgentRef,
  network: Network,
  details: DetailLookup = ownDetail
): { title: string; meta: string } {
  const { title, kind, of } = refParts(ref, network, details)
  return { title, meta: `${kind} · ${of}` }
}

export function refParts(
  ref: AgentRef,
  network: Network,
  details: DetailLookup = ownDetail
): { title: string; kind: "Claim" | "Source" | "Proposal"; of: string } {
  const section = (id: string) => network.sections.find((s) => s.id === id)
  const pipeline = (id: string) => network.pipelines.find((p) => p.id === id)
  const of = (id: string) => {
    const found = section(id)
    return found ? sectionLabel(found) : id
  }
  switch (ref.kind) {
    case "claim":
      return {
        title: ref.attribute,
        kind: "Claim",
        of:
          ref.owner === "pipeline"
            ? (() => {
                const found = pipeline(ref.ownerId)
                return found ? pipelineLabel(found) : ref.ownerId
              })()
            : of(ref.ownerId),
      }
    case "citation": {
      const found = section(ref.sectionId)
      const claim = found
        ? claimsWith(details, found).find((c) => c.attribute === ref.attribute)
        : undefined
      const cited = claim?.citations[ref.index]
      return {
        title: cited?.source ?? "Source",
        kind: "Source",
        of: `${ref.attribute} of ${of(ref.sectionId)}`,
      }
    }
    case "proposal":
      return {
        title:
          ref.what === "end"
            ? "Proposed end"
            : ref.what === "cut"
              ? "Proposed cut"
              : ref.what === "pipeline"
                ? "Proposed pipeline"
                : `${ref.attribute}, proposed`,
        kind: "Proposal",
        of: of(ref.sectionId),
      }
  }
}

/**
 * Sections of one pipeline attached to the next question for the Agent:
 * some of them, or "all". One attachment per pipeline.
 */
export interface AgentAttachment {
  pipelineId: string
  sectionIds: readonly string[] | "all"
}

export function sectionIdsOf(
  attachments: readonly AgentAttachment[],
  inPipeline: ReadonlyMap<string, readonly string[]>
): string[] {
  return [
    ...new Set(
      attachments.flatMap((a) =>
        a.sectionIds === "all"
          ? (inPipeline.get(a.pipelineId) ?? [])
          : a.sectionIds
      )
    ),
  ]
}

/** One attached thing as the service receives it: its kind and store id. */
export interface QuestionItem {
  kind: "pipeline" | "section" | "claim" | "citation" | "link"
  /** The store id, where the data has one. */
  id: string | null
  /** Where it is when it has no id: the section or pipeline and attribute. */
  on?: { sectionId?: string; pipelineId?: string; attribute?: string }
}

/** What the person changed on a waiting search card, only what changed. */
export interface SearchChange {
  attributes?: string[]
  /** [from, to]; empty once the years were taken off. */
  years?: number[]
  places?: string[]
}

/** A button the person pressed: code acts on it, no model reads it. */
export interface QuestionAction {
  /**
   * propose: write a finding to store; search: start the search an offer in
   * the thread holds, by its id; outcome: what came of a card (a change made
   * by Studio, declined, failed, out of date; a search not run; a finding
   * dismissed), recorded in the thread; fresh_start: clear the messages, keep
   * findings.
   */
  kind: "propose" | "search" | "outcome" | "fresh_start" | "way"
  /** For propose: the finding's handle in the conversation (F1). */
  finding?: string
  /**
   * For propose: where it goes, by store id. The finding's section when
   * left out; or the pipeline that section is confirmed part of, for an owner.
   */
  target?: string
  /**
   * For search and outcome: the offer's id, or for outcome a finding's handle.
   * For way: the next step's id; the Agent answers with the card that acts.
   */
  offer?: string
  /** For outcome: what came of it. */
  state?: OutcomeState
  /** For outcome: what happened, in Studio's words (who, when, or why it failed). */
  detail?: string
  /**
   * For way with no offer: a section's fact to search for, pressed on an
   * Unknown fact; the Agent answers with the search card.
   */
  section_id?: string
  attribute?: string
  /** For search: what the person changed on the card before pressing Search. */
  change?: SearchChange
}

/** What came of a card (studio/agent/src/answer/schemas.py, OutcomeState). */
export type OutcomeState =
  "done" | "declined" | "failed" | "out_of_date" | "dismissed" | "undone"

/**
 * What the screen shows when a question is asked, as counts and words, never
 * ids (studio/agent/src/answer/schemas.py, Looking): the Agent can say it and
 * knows what "these" means; it reads no section from it.
 */
export interface Looking {
  /** How many sections are selected. */
  selected: number
  /** The rule that selected them, when the chat did. */
  selected_by?: string
  /** What the left list chose: "All sections", "Unplaced" or a pipeline's name. */
  chosen?: string
  /** The fact the table groups by, as the Group menu words it. */
  grouped_by?: string
  /** The pipelines the map does not draw, by name. */
  hidden?: string[]
  /** Each filter in force, as its chip words it. */
  filters: string[]
  /** What is typed in the search box. */
  query?: string
  /**
   * Where the map is, while its line is on the card: the place at its
   * centre (null where none is named), its width and its bounds.
   */
  map_view?: {
    place: string | null
    across_km: number
    bounds: [number, number, number, number]
  }
}

/** Everything a question carries. Nothing else is sent. */
export interface Question {
  words: string
  about: QuestionItem[]
  /** Store's key for the network on screen ("gas"), never its title: the Agent reads only it. */
  network: string
  action?: QuestionAction
  view?: Looking
  tags?: QuestionTag[]
}

function sectionItems(
  attached: AgentAttachment,
  network: Network
): QuestionItem[] {
  const pipeline = network.pipelines.find((p) => p.id === attached.pipelineId)
  // A whole pipeline is asked about as the pipeline itself.
  if (attached.sectionIds === "all" && pipeline) {
    return [{ kind: "pipeline", id: pipeline.id }]
  }
  const ids =
    attached.sectionIds === "all"
      ? network.sections
          .filter((s) => s.pipelineId === attached.pipelineId)
          .map((s) => s.id)
      : attached.sectionIds
  return ids.map((id) => ({ kind: "section", id }))
}

function refItem(
  ref: AgentRef,
  network: Network,
  details: DetailLookup
): QuestionItem {
  const section = (id: string): Section | undefined =>
    network.sections.find((s) => s.id === id)
  const claimsOfId = (id: string) => {
    const found = section(id)
    return found ? claimsWith(details, found) : []
  }
  switch (ref.kind) {
    case "claim": {
      const claims =
        ref.owner === "pipeline"
          ? (network.pipelines.find((p) => p.id === ref.ownerId)?.claims ?? [])
          : claimsOfId(ref.ownerId)
      const claim = claims.filter((c) => c.attribute === ref.attribute)[
        ref.index ?? 0
      ]
      return {
        kind: "claim",
        id: claim?.id ?? null,
        on: {
          [ref.owner === "pipeline" ? "pipelineId" : "sectionId"]: ref.ownerId,
          attribute: ref.attribute,
        },
      }
    }
    case "citation": {
      const cited = claimsOfId(ref.sectionId).find(
        (c) => c.attribute === ref.attribute
      )?.citations[ref.index]
      return {
        kind: "citation",
        id: cited?.id ?? null,
        on: { sectionId: ref.sectionId, attribute: ref.attribute },
      }
    }
    case "proposal": {
      const found = section(ref.sectionId)
      if (ref.what === "value") {
        const candidate = (found ? claimsWith(details, found) : []).find(
          (c) => c.attribute === ref.attribute
        )?.proposals[Number(ref.key)]
        return {
          kind: "claim",
          id: candidate?.id ?? null,
          on: { sectionId: ref.sectionId, attribute: ref.attribute },
        }
      }
      // Ends, cuts and memberships are links in store.
      return { kind: "link", id: ref.key, on: { sectionId: ref.sectionId } }
    }
  }
}

export interface Mentioned {
  kind: QuestionTag["kind"]
  attachments: readonly AgentAttachment[]
}

/**
 * The question as it leaves Studio: the words, each thing by kind and id.
 * `details` finds a section's claims: on store's data, read them first
 * (`ensureDetails`), or a claim goes by its section and attribute, without
 * its id.
 */
export function buildQuestion({
  words,
  tagged = [],
  sections,
  refs,
  network,
  details = ownDetail,
}: {
  words: string
  tagged?: readonly Tag<Mentioned>[]
  sections: readonly AgentAttachment[]
  refs: readonly AgentRef[]
  network: Network
  details?: DetailLookup
}): Question {
  const named = tagged.map(({ start, end, item }) => ({
    start,
    end,
    kind: item.kind,
    items: item.attachments.flatMap((a) => sectionItems(a, network)),
  }))
  const seen = new Set<string>()
  const about = [
    ...named.flatMap((tag) => tag.items),
    ...sections.flatMap((s) => sectionItems(s, network)),
    ...refs.map((ref) => refItem(ref, network, details)),
  ].filter(({ kind, id }) => {
    if (id === null) return true
    const key = `${kind}:${id}`
    return !seen.has(key) && seen.add(key)
  })
  return {
    words: words.trim(),
    about,
    network: networkKey(network),
    ...(named.length > 0
      ? {
          tags: named.map(({ start, end, kind, items }) => ({
            start,
            end,
            kind,
            ids: items.flatMap((item) => item.id ?? []),
          })),
        }
      : {}),
  }
}

/**
 * Every proposal waiting on one claim of a section, as references. Before
 * the section's detail is read, the list's count says how many candidates
 * wait; each is named by its place, and its id is looked up when the
 * question is built (`buildQuestion`, after `ensureDetails`).
 */
export function proposalRefs(
  section: Section,
  attribute: string,
  details: DetailLookup = ownDetail
): AgentRef[] {
  const claim = claimsWith(details, section).find(
    (c) => c.attribute === attribute
  )
  const waiting =
    claim?.proposals.length ??
    section.values.find((v) => v.attribute === attribute)?.proposals ??
    0
  return [
    ...Array.from({ length: waiting }, (_, index): AgentRef => ({
      kind: "proposal",
      sectionId: section.id,
      what: "value",
      attribute,
      key: String(index),
    })),
    ...proposedEndsFor(section, attribute).map((end): AgentRef => ({
      kind: "proposal",
      sectionId: section.id,
      what: end.kind,
      attribute,
      key: end.id,
    })),
  ]
}

/** The pipelines proposed for a section, as references. */
export function membershipRefs(section: Section): AgentRef[] {
  return section.proposedMemberships.map((m) => ({
    kind: "proposal",
    sectionId: section.id,
    what: "pipeline",
    attribute: "Pipeline",
    key: m.id,
  }))
}

/** The read-only questions a person can start from a thing. */
export const STARTERS = {
  say: "What is known about this?",
  unknown: "Why is this Unknown?",
  proposed: "What is proposed here, and why?",
  // What code works out around a section, and the leads it finds (Figma section 13).
  surrounds: "What surrounds this section?",
  lookFor: "What could we look for here?",
} as const

/**
 * The question "Find a source" writes in the Agent's box for one fact of a
 * section or a pipeline, named by its code: "Find a source for the
 * Operator of P-017". Nothing is sent until the person sends it.
 */
export function findSourceWords(attribute: string, code: string): string {
  return `Find a source for the ${attribute} of ${code}`
}
