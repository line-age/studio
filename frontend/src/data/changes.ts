import { assertNever } from "@/lib/assert-never"

import { claimsWith, ownDetail, type DetailLookup } from "./detail"
import { goneYear } from "./evidence"
import { contradiction, disagreeWords, entriesOf, shownValue } from "./facts"
import { wordsOf } from "./network-words"
import {
  withClaims,
  withDerivedRows,
  type Claim,
  type ClaimEntry,
  type Geometry,
  type Network,
  type Pipeline,
  type Section,
} from "./schema"
import { shortId } from "./short-id"
import { attributeStoreKey } from "./store/to-network"
import { editsBundle, PIPELINE_KEYS } from "./store/write-edits"
import {
  claimIdsOf,
  decideMembershipsBundle,
  idsOf,
  mergeBundles,
  patchSections,
  placeBundle,
  postBundle,
  reviewClaim,
  reviewLink,
  type MovedLine,
  type Target,
} from "./store/write"
import { tracedWords } from "./traced-words"

/*
 * What a person changes in Studio, in one type. On the sample a change is
 * applied in memory (`applyChange`), so tests and the demo work; on store's
 * data it is sent (`sendChange`) and the network is read again. Nothing is
 * shown as done until store says so.
 */

/** A candidate claim on a section or a pipeline: which one, by its place. */
export interface ProposalAt {
  owner: "section" | "pipeline"
  ownerId: string
  attribute: string
  /** Which of the claim's proposals, by place: only for display. */
  index: number
  /**
   * The candidate claim's id, where the data has one. Store is told by it,
   * never by place, so a list that changed in between cannot decide the
   * wrong one.
   */
  id?: string
}

/** A typed value for one of a pipeline's own claims (Name, Owner, Operator). */
export interface PipelineEdit {
  attribute: string
  value: string
}

export type Change =
  /** Make a pipeline, add to one, move, remove: one change. */
  | { kind: "place"; sectionIds: readonly string[]; target: Target }
  /** A pipeline's sections: some added, some removed, in one save. */
  | {
      kind: "members"
      pipelineId: string
      add: readonly string[]
      remove: readonly string[]
    }
  /**
   * Claims a person just wrote, taken back (Undo on store): each rejected.
   * Store never deletes; a rejected claim stays in the history.
   */
  | { kind: "reject-claims"; claimIds: readonly string[] }
  /** A pipeline's own claims, as a person typed them, and why. */
  | {
      kind: "edit-pipeline"
      pipelineId: string
      edits: readonly PipelineEdit[]
      note: string
    }
  /**
   * Sections' lines as a person moved them on the map, all or none: the one
   * edited and those joined to it. Each names the claim it replaces, where
   * the data has one.
   */
  | {
      kind: "move-lines"
      moved: readonly (Omit<MovedLine, "claimId"> & { claimId?: string })[]
    }
  /** A proposed pipeline, decided whole. */
  | { kind: "decide-pipeline"; pipelineId: string; verdict: Verdict }
  /** A proposed end (`same_as`). A proposed cut is never decided here. */
  | { kind: "decide-end"; sectionId: string; endId: string; verdict: Verdict }
  | { kind: "decide-claim"; at: ProposalAt; verdict: Verdict }

export type Verdict = "confirm" | "reject"

/**
 * A proposed pipeline, as a whole decision: the memberships a confirm makes
 * (sections in no pipeline) and the sections it leaves where they are,
 * because they are already in another one (they keep their proposal).
 */
export interface PipelineDecision {
  pipeline: Pipeline
  /** Every section proposed into it, with the proposal. */
  proposed: {
    section: Section
    linkId: string
    score: number
    proposer?: string
  }[]
  /** The ones a confirm places: in no pipeline yet. */
  confirms: { section: Section; linkId: string }[]
  /** Already in another pipeline: a confirm leaves them there. */
  placed: Section[]
}

export function pipelineDecision(
  network: Network,
  pipelineId: string
): PipelineDecision | null {
  const pipeline = network.pipelines.find((p) => p.id === pipelineId)
  if (!pipeline) return null
  const proposed = network.sections.flatMap((section) =>
    section.proposedMemberships
      .filter((m) => m.pipelineId === pipelineId)
      .map((m) => ({
        section,
        linkId: m.id,
        score: m.score,
        ...(m.proposer ? { proposer: m.proposer } : {}),
      }))
  )
  if (proposed.length === 0) return null
  return {
    pipeline,
    proposed,
    confirms: proposed
      .filter((p) => p.section.pipelineId === null)
      .map(({ section, linkId }) => ({ section, linkId })),
    placed: proposed
      .filter((p) => p.section.pipelineId !== null)
      .map((p) => p.section),
  }
}

/** Every proposed pipeline: a pipeline some section is proposed into. */
export function proposedPipelines(network: Network): PipelineDecision[] {
  const ids = new Set(
    network.sections.flatMap((s) =>
      s.proposedMemberships.map((m) => m.pipelineId)
    )
  )
  return [...ids].flatMap((id) => pipelineDecision(network, id) ?? [])
}

function claimAt(
  network: Network,
  at: ProposalAt,
  details: DetailLookup
): Claim | undefined {
  if (at.owner === "pipeline") {
    return network.pipelines
      .find((p) => p.id === at.ownerId)
      ?.claims.find((c) => c.attribute === at.attribute)
  }
  const section = network.sections.find((s) => s.id === at.ownerId)
  return section
    ? claimsWith(details, section).find((c) => c.attribute === at.attribute)
    : undefined
}

/** The id a new pipeline gets on the sample, from the action's key. */
export function newPipelineId(key: string): string {
  return `new-${key}`
}

/** What a person said of a new pipeline: its name first, nothing left empty. */
function factsOf(target: Target): PipelineEdit[] {
  if (target.kind !== "new") return []
  return [
    ...(target.name ? [{ attribute: "Name", value: target.name }] : []),
    ...(target.facts ?? []),
  ].flatMap(({ attribute, value }) =>
    value.trim() ? [{ attribute, value: value.trim() }] : []
  )
}

/** Apply `change` to the sample, in memory. Pure. */
export function applyChange(
  network: Network,
  change: Change,
  key: string
): Network {
  switch (change.kind) {
    case "place": {
      const { target } = change
      const ids = new Set(change.sectionIds)
      const made = target.kind === "new" ? newPipelineId(key) : null
      const to = target.kind === "pipeline" ? target.pipelineId : made
      const facts = factsOf(target)
      const name = facts.find((f) => f.attribute === "Name")?.value
      const pipelines =
        made !== null
          ? [
              ...network.pipelines,
              {
                id: made,
                code: shortId(made),
                name: name ?? null,
                claims: facts.map((f) => personClaim(f.attribute, f.value, "")),
              },
            ]
          : network.pipelines
      return {
        ...network,
        pipelines,
        sections: network.sections.map((s) => {
          if (!ids.has(s.id)) return s
          const rest = { ...s }
          delete rest.membershipId
          const moved = {
            ...rest,
            pipelineId: to,
            // A confirmed membership answers a proposal into the same pipeline.
            proposedMemberships: s.proposedMemberships.filter(
              (m) => m.pipelineId !== to
            ),
          }
          return facts.length > 0
            ? withDerivedRows(moved, pipelines, wordsOf(network))
            : moved
        }),
      }
    }
    case "members": {
      const added = applyChange(
        network,
        {
          kind: "place",
          sectionIds: change.add,
          target: { kind: "pipeline", pipelineId: change.pipelineId },
        },
        key
      )
      return applyChange(
        added,
        { kind: "place", sectionIds: change.remove, target: { kind: "none" } },
        key
      )
    }
    case "reject-claims":
      // Only store's claims have ids; the sample's Undo puts back the
      // network as it was instead.
      return network
    case "move-lines": {
      const lines = new Map(change.moved.map((m) => [m.sectionId, m.geometry]))
      return {
        ...network,
        sections: network.sections.map((s) => {
          const geometry = lines.get(s.id)
          return geometry && s.claims
            ? withClaims({ ...s, geometry }, movedClaims(s, s.claims, geometry))
            : s
        }),
      }
    }
    case "edit-pipeline": {
      const pipelines = network.pipelines.map((p) => {
        if (p.id !== change.pipelineId) return p
        let claims = p.claims
        for (const edit of change.edits) {
          const claim = personClaim(edit.attribute, edit.value, change.note)
          const at = claims.findIndex((c) => c.attribute === edit.attribute)
          claims =
            at === -1
              ? [...claims, claim]
              : claims.map((c, i) => (i === at ? claim : c))
        }
        const name = change.edits.find((e) => e.attribute === "Name")
        return { ...p, claims, ...(name ? { name: name.value.trim() } : {}) }
      })
      // Its sections read their Owner and Operator from it again.
      return {
        ...network,
        pipelines,
        sections: network.sections.map((s) =>
          s.pipelineId === change.pipelineId
            ? withDerivedRows(s, pipelines, wordsOf(network))
            : s
        ),
      }
    }
    case "decide-pipeline": {
      const decision = pipelineDecision(network, change.pipelineId)
      if (!decision) return network
      const confirms = new Set(decision.confirms.map((c) => c.section.id))
      return {
        ...network,
        sections: network.sections.map((s) => {
          const keeps =
            change.verdict === "confirm" && !confirms.has(s.id)
              ? s.proposedMemberships
              : s.proposedMemberships.filter(
                  (m) => m.pipelineId !== change.pipelineId
                )
          if (keeps === s.proposedMemberships) return s
          return {
            ...s,
            pipelineId:
              change.verdict === "confirm" && confirms.has(s.id)
                ? change.pipelineId
                : s.pipelineId,
            proposedMemberships: keeps,
          }
        }),
      }
    }
    case "decide-end":
      return {
        ...network,
        sections: network.sections.map((s) =>
          s.id === change.sectionId
            ? {
                ...s,
                proposedEnds: s.proposedEnds.filter(
                  (e) => e.id !== change.endId
                ),
                ...confirmedEnd(s, change.endId, change.verdict),
              }
            : s
        ),
      }
    case "decide-claim": {
      const { at } = change
      const now = new Date().toISOString()
      const decide = (claims: Claim[]) =>
        claims.map((c) =>
          c.attribute === at.attribute
            ? decideOn(c, at.index, change.verdict, now)
            : c
        )
      return at.owner === "section"
        ? {
            ...network,
            sections: network.sections.map((s) =>
              s.id === at.ownerId && s.claims
                ? withClaims(s, decide(s.claims))
                : s
            ),
          }
        : withPipelineClaims(network, at.ownerId, decide)
    }
  }
}

/** The Geometry row after a person moved the line: it cites what it did before. */
function movedClaims(
  section: Section,
  claims: Claim[],
  geometry: Geometry
): Claim[] {
  return claims.map((c) =>
    c.attribute === "Geometry" && c.value !== null
      ? {
          ...c,
          value: tracedWords(geometry),
          madeAt: new Date().toISOString().slice(0, 10),
          setBy: "You",
          replaced: [c.value],
          replacedLine: section.geometry,
        }
      : c
  )
}

/**
 * A pipeline's own claims changed on the sample; its sections read their
 * Owner and Operator from it again.
 */
const END_RELATION = { end: "same_as", cut: "overlaps" } as const

function confirmedEnd(
  section: Section,
  endId: string,
  verdict: Verdict
): Pick<Section, "links"> | Record<string, never> {
  const end = section.proposedEnds.find((e) => e.id === endId)
  if (!end || verdict !== "confirm") return {}
  const year = goneYear(end.citations)
  return {
    links: [
      ...(section.links ?? []),
      {
        id: end.id,
        relation: END_RELATION[end.kind],
        otherSectionId: end.otherSectionId,
        status: "confirmed",
        gone: true,
        ...(year === null ? {} : { goneYear: year }),
      },
    ],
  }
}

function withPipelineClaims(
  network: Network,
  pipelineId: string,
  change: (claims: Claim[]) => Claim[]
): Network {
  const pipelines = network.pipelines.map((p) =>
    p.id === pipelineId ? { ...p, claims: change(p.claims) } : p
  )
  return {
    ...network,
    pipelines,
    sections: network.sections.map((s) =>
      s.pipelineId === pipelineId
        ? withDerivedRows(s, pipelines, wordsOf(network))
        : s
    ),
  }
}

/**
 * A proposal decided on the sample, as store would hold it after: rejected,
 * it is gone; accepted, it is an accepted claim of the fact beside the others
 * (nothing is replaced, R7), who found it kept, "You" accepted it now. The
 * row is worded again by facts.ts: its value what holds now, its warning
 * when two values cannot both hold.
 */
function decideOn(
  claim: Claim,
  index: number,
  verdict: Verdict,
  now: string
): Claim {
  const proposal = claim.proposals[index]
  if (!proposal) return claim
  const entries = entriesOf(claim)
  const waiting = entries.filter((e) => e.state === "proposed")
  const decided =
    (proposal.id !== undefined
      ? waiting.find((e) => e.id === proposal.id)
      : undefined) ?? waiting[index]
  // Nothing in the entries matches: nothing is decided, rather than half.
  if (!decided) return claim
  const proposals = claim.proposals.filter((_, i) => i !== index)
  if (verdict === "reject")
    return {
      ...claim,
      proposals,
      entries: entries.filter((e) => e !== decided),
    }
  const next = entries.map((e): ClaimEntry =>
    e === decided
      ? { ...e, state: "accepted", acceptedBy: "You", acceptedAt: now }
      : e
  )
  const accepted = next.filter((e) => e.state === "accepted")
  // A value of the section's own now: the pipeline's no longer stands for it.
  const own = accepted.filter((e) => !e.fromPipeline)
  const holding = own.length > 0 ? own : accepted
  const key = attributeStoreKey(claim.attribute) ?? claim.attribute
  const stated = holding.map((e) => ({ value: e.value, valid: e.valid }))
  const pair = contradiction(key, stated)
  const rest = { ...claim }
  delete rest.notice
  if (own.length > 0) delete rest.fromPipeline
  return {
    ...rest,
    value: shownValue(key, stated),
    citations: [...claim.citations, proposal.citation],
    proposals,
    entries: own.length > 0 ? next.filter((e) => !e.fromPipeline) : next,
    ...(pair ? { notice: disagreeWords(pair, key) } : {}),
  }
}

/** A person's typed value on the sample: cited to "Studio edit", like Edit. */
function personClaim(attribute: string, value: string, note: string): Claim {
  return {
    attribute,
    value: value.trim(),
    citations: [
      { source: "Studio edit", ...(note.trim() ? { quote: note.trim() } : {}) },
    ],
    proposals: [],
    madeAt: new Date().toISOString().slice(0, 10),
  }
}

/** A section as a write needs it: its id and its confirmed membership. */
function placedOf(network: Network, ids: readonly string[]) {
  const byId = new Map(network.sections.map((s) => [s.id, s]))
  const sections = ids.map((id) => {
    const s = byId.get(id)
    if (!s) throw new MissingIdError("section")
    return {
      id: s.id,
      pipelineId: s.pipelineId,
      ...(s.membershipId ? { membershipId: s.membershipId } : {}),
    }
  })
  if (sections.some((s) => s.pipelineId !== null && !s.membershipId))
    throw new MissingIdError("membership")
  return sections
}

/** A pipeline's typed values as a bundle part, on `feature` (an id or a ref). */
function pipelineEditsBundle(
  feature: string,
  edits: readonly PipelineEdit[],
  note: string,
  key?: string
) {
  return editsBundle(
    edits.map((edit) => ({
      feature,
      key: PIPELINE_KEYS[edit.attribute] ?? attributeStoreKey(edit.attribute),
      label: edit.attribute,
      value: edit.value,
    })),
    note,
    key
  )
}

/**
 * The changes that put back what `change` did, worked out from the network
 * as it was before it (`before`) and what it made: sections go back to the
 * pipeline they were in, or to none; claims written are rejected. A pipeline
 * Make pipeline made stays, empty: store never deletes. Only the changes a
 * person makes in a modal are undone this way; a decision is not.
 */
export function inverseOf(
  before: Network,
  change: Change,
  made: Made
): Change[] {
  const byId = new Map(before.sections.map((s) => [s.id, s]))
  /** Put each section back where it was, one change per place. */
  const back = (ids: readonly string[]): Change[] => {
    const places = new Map<string | null, string[]>()
    for (const id of ids) {
      const was = byId.get(id)?.pipelineId ?? null
      places.set(was, [...(places.get(was) ?? []), id])
    }
    return [...places].map(([pipelineId, sectionIds]) => ({
      kind: "place",
      sectionIds,
      target:
        pipelineId === null
          ? { kind: "none" }
          : { kind: "pipeline", pipelineId },
    }))
  }
  const rejected: Change[] =
    made.claimIds.length > 0
      ? [{ kind: "reject-claims", claimIds: made.claimIds }]
      : []
  switch (change.kind) {
    case "place":
      return [...back(change.sectionIds), ...rejected]
    case "members":
      return [...back([...change.add, ...change.remove])]
    case "edit-pipeline":
      return rejected
    // A decision is not undone this way (see above). Neither is a moved
    // line: the earlier one is kept, and a person can draw it back.
    case "move-lines":
    case "reject-claims":
    case "decide-pipeline":
    case "decide-end":
    case "decide-claim":
      return []
    default:
      return assertNever(change)
  }
}

/** A write needs ids from store; the sample has none for some things. */
class MissingIdError extends Error {
  constructor(what: string) {
    super(`This ${what} is not saved yet, so it cannot be changed here.`)
    this.name = "MissingIdError"
  }
}

/** What a change made: the claims its Undo takes back, and a new pipeline. */
export interface Made {
  claimIds: string[]
  pipelineId?: string
}

/** What a change makes on the sample, where only a pipeline has an id. */
export function madeOnSample(change: Change, key: string): Made {
  return change.kind === "place" && change.target.kind === "new"
    ? { claimIds: [], pipelineId: newPipelineId(key) }
    : { claimIds: [] }
}

/** Send `change` to store. Resolves with what it made, for its Undo. */
export async function sendChange(
  network: Network,
  change: Change,
  key: string,
  /** Sections' details, for a candidate named by place and not by id. */
  details: DetailLookup = ownDetail
): Promise<Made> {
  const none: Made = { claimIds: [] }
  switch (change.kind) {
    case "place": {
      const sections = placedOf(network, change.sectionIds)
      const bundle = placeBundle(sections, change.target, key, network.network)
      const facts = factsOf(change.target)
      const answer = await postBundle(
        facts.length > 0
          ? mergeBundles(bundle, pipelineEditsBundle("line", facts, "", key))
          : bundle
      )
      const line = idsOf(answer).line
      return {
        claimIds: claimIdsOf(answer),
        ...(change.target.kind === "new" && line != null
          ? { pipelineId: String(line) }
          : {}),
      }
    }
    case "members": {
      const target: Target = { kind: "pipeline", pipelineId: change.pipelineId }
      await postBundle(
        mergeBundles(
          placeBundle(
            placedOf(network, change.add),
            target,
            key,
            network.network
          ),
          placeBundle(
            placedOf(network, change.remove),
            { kind: "none" },
            key,
            network.network
          )
        )
      )
      return none
    }
    case "edit-pipeline":
      if (change.edits.length === 0) return none
      return {
        claimIds: claimIdsOf(
          await postBundle(
            pipelineEditsBundle(change.pipelineId, change.edits, change.note)
          )
        ),
      }
    case "move-lines":
      await patchSections(
        change.moved.map(({ claimId, ...line }) => {
          if (!claimId) throw new MissingIdError("line")
          return { ...line, claimId }
        }),
        key
      )
      return none
    case "reject-claims":
      // One review each: store has no bundle for claim reviews yet.
      for (const id of change.claimIds) await reviewClaim(id, "reject")
      return none
    case "decide-pipeline": {
      const decision = pipelineDecision(network, change.pipelineId)
      if (!decision) return none
      const linkIds =
        change.verdict === "confirm"
          ? decision.confirms.map((c) => c.linkId)
          : decision.proposed.map((p) => p.linkId)
      if (linkIds.length === 0) return none
      await postBundle(decideMembershipsBundle(linkIds, change.verdict))
      return none
    }
    case "decide-end":
      await reviewLink(change.endId, change.verdict)
      return none
    case "decide-claim": {
      const id =
        change.at.id ??
        claimAt(network, change.at, details)?.proposals[change.at.index]?.id
      if (!id) throw new MissingIdError("claim")
      await reviewClaim(id, change.verdict === "confirm" ? "accept" : "reject")
      return none
    }
  }
}
