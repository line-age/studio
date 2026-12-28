import { z } from "zod"

import {
  GAS_WORDS,
  NETWORK_KEYS,
  wordsOf,
  type NetworkWords,
} from "./network-words"

import { statusWords } from "./evidence"
import { statedKeyOf } from "./fact-catalogue"
import {
  buildDateOf,
  entriesOf,
  factRow,
  FROM_PIPELINE_KEYS,
  numberOf,
} from "./facts"

/*
 * The fixture format, version 2. docs/fixtures.md explains it in words. A
 * version 1 file still loads: everything version 2 adds is optional.
 *
 * Terms follow controlplane/glossary.md: a section is a continuous stretch of
 * line; a claim is one statement about one attribute of one section; a
 * citation points at the source that supports a claim. The interface uses the
 * same words.
 */

const position = z.tuple([
  z.number().min(-180).max(180),
  z.number().min(-90).max(90),
])

const lineString = z.object({
  type: z.literal("LineString"),
  coordinates: z.array(position).min(2),
})

const multiLineString = z.object({
  type: z.literal("MultiLineString"),
  coordinates: z.array(z.array(position).min(2)).min(1),
})

const geometry = z.discriminatedUnion("type", [lineString, multiLineString])

/**
 * What the source does for the claim: a map shows the line or leaves it out,
 * a text states it, or a source confirms what another said.
 */
export const citationRoles = [
  "map_shows",
  "map_omits",
  "states",
  "confirms",
] as const

/** Whether a role read from outside is one Studio has words for. */
export const isCitationRole = (role: unknown): role is CitationRole =>
  citationRoles.some((known) => known === role)

const citation = z.object({
  /** The citation's id where the data has one. */
  id: z.string().min(1).optional(),
  /** What is cited, as a person would write it: a map edition, a journal issue. */
  source: z.string().min(1),
  role: z.enum(citationRoles).optional(),
  /**
   * For a map: the date its content is as of, as the source gives it
   * ("1931", "1929-08"). Never a build date.
   */
  asOf: z.string().min(1).optional(),
  /** Where in the source: page, grid reference. */
  locator: z.string().min(1).optional(),
  /** The trace file a map reading was drawn in. Not a place in the source. */
  file: z.string().min(1).optional(),
  /** The passage in the source's own words (an attestation). */
  quote: z.string().min(1).optional(),
  /** The source's own identifier, as recorded: for a map sheet, its scan. */
  identifier: z.string().min(1).optional(),
  /** How sure whoever cited it was, from 0 to 1. Absent when not given. */
  confidence: z.number().min(0).max(1).optional(),
  /** The source's own address on the web, where it has one. */
  url: z.string().min(1).optional(),
  /** A captured copy's address (for example, the Wayback Machine), where there is one. */
  archiveUrl: z.string().min(1).optional(),
  /** The source's id in store, so citations of the same source group together. */
  sourceId: z.string().min(1).optional(),
  /** The source's kind, as store names it: "map_sheet", a web page, a text document. */
  sourceKind: z.string().min(1).optional(),
  /**
   * Set when the claim cited is another feature's, which the section has
   * through a confirmed link (a line traced as gone that a person matched to
   * it, the section it was split from): that feature's id. The section stays
   * its own record; this is its history.
   */
  inheritedFrom: z.string().min(1).optional(),
})

const proposal = z.object({
  /** The candidate claim's id where the data has one. */
  id: z.string().min(1).optional(),
  value: z.string().min(1),
  /** The tool that found it, where the data says. */
  foundBy: z.string().min(1).optional(),
  citation,
})

/**
 * An end or a cut that a tool proposes for a section, because a later map no
 * longer shows all or part of it. Shown, never applied.
 */
const proposedEnd = z.object({
  id: z.string().min(1),
  /** "end": the whole section is gone. "cut": part of it is. */
  kind: z.enum(["end", "cut"]),
  /** The line traced as gone. It is in no list and no count. */
  otherSectionId: z.string().min(1),
  /** How well the two lines agree, 0 to 1. */
  score: z.number().min(0).max(1),
  /** The tool that proposed it. Never a person's name. */
  proposer: z.string().min(1).optional(),
  /**
   * The route of the line traced as gone. On store's data it comes with the
   * section's detail, when the section is opened.
   */
  geometry: geometry.optional(),
  /** The map that last shows the line, and the one that leaves it out. */
  citations: z.array(citation).default([]),
})

/**
 * One claim as store holds it, behind a row: an accepted one, or a proposed
 * one waiting for a person. The fact window shows one card per entry. Who
 * found, accepted or set it is shown there only, never in a list.
 */
const claimEntry = z.object({
  id: z.string().min(1).optional(),
  value: z.string().min(1),
  state: z.enum(["accepted", "proposed"]),
  /** The period the claim holds for, as the source gave it. */
  valid: z.string().min(1).optional(),
  /** When the claim was made, as a date. */
  madeAt: z.string().min(1).optional(),
  /** The tool that found it; absent when a person wrote it. */
  foundBy: z.string().min(1).optional(),
  /** The person who wrote it directly. */
  setBy: z.string().min(1).optional(),
  /** The person who accepted it, and when. */
  acceptedBy: z.string().min(1).optional(),
  acceptedAt: z.string().min(1).optional(),
  /** The values this claim took the place of, by a person's correction. */
  replaced: z.array(z.string().min(1)).default([]),
  /** For a traced line: the line it took the place of, to draw it. */
  replacedLine: geometry.optional(),
  /** The section's history it comes from (a feature id), when not its own. */
  inheritedFrom: z.string().min(1).optional(),
  /** The pipeline it is read from (its id): the section has no value of its own. */
  fromPipeline: z.string().min(1).optional(),
  citations: z.array(citation).default([]),
})

const claim = z
  .object({
    /** The claim's id where the data has one. */
    id: z.string().min(1).optional(),
    attribute: z.string().min(1),
    /** null means Unknown. Never an empty string, a dash or a guess. */
    value: z.string().min(1).nullable(),
    /** The period the claim holds for, as the source gave it ("../1929-08"). */
    valid: z.string().min(1).optional(),
    /** When the claim was made in the data, as a date ("2026-11-13"). */
    madeAt: z.string().min(1).optional(),
    citations: z.array(citation).default([]),
    /** What the AI proposes. Shown, never applied. */
    proposals: z.array(proposal).default([]),
    /**
     * Every claim behind the row, one each, accepted first. Absent where the
     * data does not keep them apart (the sample): `entriesOf` derives them.
     */
    entries: z.array(claimEntry).optional(),
    /** Accepted claims with no citation: not values, counted so a person sees why. */
    uncited: z.number().int().min(1).optional(),
    /** Something to check about the value, in one sentence (the warning icon). */
    notice: z.string().min(1).optional(),
    /** No value of the section's own: read from its pipeline. */
    fromPipeline: z.literal(true).optional(),
    /** The values a person's edit replaced, where the data keeps no entries. */
    replaced: z.array(z.string().min(1)).optional(),
    /** The line a person's new one replaced, and who drew that one, there too. */
    replacedLine: geometry.optional(),
    setBy: z.string().min(1).optional(),
  })
  .superRefine((c, ctx) => {
    if (c.value !== null && c.citations.length === 0) {
      ctx.addIssue({
        code: "custom",
        message:
          "A value needs at least one citation. Without one, set value to null (Unknown).",
        path: ["citations"],
      })
    }
    if (c.value === null && c.citations.length > 0) {
      ctx.addIssue({
        code: "custom",
        message: "An Unknown claim (value null) cannot carry citations.",
        path: ["citations"],
      })
    }
  })

/**
 * What one claim row of a section says, without its sources: the value (null
 * is Unknown) and how many candidate values wait on it. The list, the counts,
 * the filters and the map read this; the claims themselves, with their
 * citations, are the section's detail. Both are worded by the same function,
 * so they never disagree.
 */
const claimValue = z.object({
  attribute: z.string().min(1),
  value: z.string().min(1).nullable(),
  proposals: z.number().int().min(0),
  /** Something to check about the value, in one sentence (the warning icon). */
  notice: z.string().min(1).optional(),
  /** No value of the section's own: read from its pipeline. */
  fromPipeline: z.literal(true).optional(),
  /** A quantity's number in one unit (the rules file's first); none for Unknown. */
  num: z.number().optional(),
  /** A quantity whose sources disagree: no single number. */
  conflict: z.literal(true).optional(),
})

const edition = z.object({
  id: z.string().min(1),
  year: z.number().int(),
  label: z.string().min(1),
})

/**
 * A pipeline: one named system of pipe as a whole, made of one or more
 * sections. Its name, owner and operator are dated, cited claims on the
 * pipeline, not on its sections, and may change over its life. An attribute
 * may come more than once, one claim per period.
 */
const pipeline = z.object({
  id: z.string().min(1),
  code: z.string().min(1),
  /** null: no source names the pipeline yet. It goes by its code. */
  name: z.string().min(1).nullable(),
  claims: z.array(claim).default([]),
})

/**
 * A tool or a person proposes that the section is part of a pipeline, and
 * nobody has confirmed it. Shown, never applied.
 */
const proposedMembership = z.object({
  id: z.string().min(1),
  pipelineId: z.string().min(1),
  score: z.number().min(0).max(1),
  /** The tool that proposed it. Never a person's name. */
  proposer: z.string().min(1).optional(),
})

/**
 * A link from a section to another section, read only: the same stretch on
 * two maps, two that overlap, or one cut into pieces. Deciding on it is the
 * merge work, not here.
 */
const sectionLink = z.object({
  id: z.string().min(1),
  relation: z.enum(["same_as", "overlaps", "cut_from", "cut_into"]),
  otherSectionId: z.string().min(1),
  status: z.enum(["confirmed", "proposed"]),
  gone: z.boolean().optional(),
  goneYear: z.number().int().optional(),
})

const section = z.object({
  id: z.string().min(1),
  code: z.string().min(1),
  /** null: no source names the section yet. It goes by its code. */
  name: z.string().min(1).nullable(),
  /**
   * The pipeline the section is confirmed part of. null: it is in no
   * pipeline, whatever is proposed for it.
   */
  pipelineId: z.string().min(1).nullable(),
  /** Store's id of the confirmed membership, where the data has one. */
  membershipId: z.string().min(1).optional(),
  proposedMemberships: z.array(proposedMembership).default([]),
  /** The editions that show this section. */
  editionIds: z.array(z.string().min(1)).min(1),
  geometry,
  /**
   * Store's id of the claim `geometry` is, from the same read: what a moved
   * line replaces. The sample has none.
   */
  lineClaimId: z.string().min(1).optional(),
  /**
   * One row per attribute: its value and the proposals waiting. Computed from
   * `claims` when the data has them (the sample); given by store's list.
   */
  values: z.array(claimValue).optional(),
  /**
   * The claims with their citations and proposals. The sample has them; on
   * store's data they are the section's detail, read when it is opened
   * (src/data/detail-store.ts), and absent here.
   */
  claims: z.array(claim).optional(),
  proposedEnds: z.array(proposedEnd).default([]),
  /**
   * Links to other sections, part of the detail like `claims`: the sample
   * may hold them; on store's data they come with the section's detail.
   */
  links: z.array(sectionLink).optional(),
  changedSinceReview: z.boolean().default(false),
  /** The day the section's record was added to Lineage, "2026-11-12". */
  addedAt: z.iso.date().optional(),
  /**
   * The person who traced the section's line from the map: store's id for
   * them, and their name. The name is shown on the screen and goes nowhere
   * else: a link names a tracer by id, and no fixture, test or screenshot
   * holds a real one.
   */
  tracedBy: z
    .object({ id: z.string().min(1), name: z.string().min(1) })
    .optional(),
})

/** One value per claim row, as the list shows it. */
export function claimValues(
  claims: readonly {
    attribute: string
    value: string | null
    valid?: string
    proposals: readonly unknown[]
    notice?: string
    fromPipeline?: true
    entries?: readonly { value: string; state: string; valid?: string }[]
  }[]
): ClaimValue[] {
  return claims.map((c) => {
    const key = statedKeyOf(c.attribute)
    // The accepted claims behind the row: kept apart in store's detail,
    // folded into the row itself in the sample.
    const accepted = c.entries
      ? c.entries.filter((e) => e.state === "accepted")
      : c.value === null
        ? []
        : [{ value: c.value, valid: c.valid }]
    return {
      attribute: c.attribute,
      value: c.value,
      proposals: c.proposals.length,
      ...(c.notice ? { notice: c.notice } : {}),
      ...(c.fromPipeline ? { fromPipeline: c.fromPipeline } : {}),
      ...(key && numberOf(key, accepted)),
    }
  })
}

/** A section with new claims, and the values the list shows of them. */
export function withClaims<
  T extends { claims?: Claim[]; values: ClaimValue[] },
>(owner: T, claims: Claim[]): T {
  return { ...owner, claims, values: claimValues(claims) }
}

const sectionWithValues = section.transform((s, ctx) => {
  if (s.values !== undefined) return { ...s, values: s.values }
  if (s.claims === undefined) {
    ctx.addIssue({
      code: "custom",
      message: "A section needs its claims, or the values of its claims.",
      path: ["claims"],
    })
    return z.NEVER
  }
  return { ...s, values: claimValues(s.claims) }
})

type ParsedSection = z.output<typeof sectionWithValues>

/** Rows worked out when a section's claims are given in full. */
const DERIVED_ROWS: readonly string[] = ["Owner", "Operator", "Build date"]
type ParsedPipeline = z.output<typeof pipeline>

/**
 * A section whose claims are given in full (the sample) gets its Owner,
 * Operator and Build date rows as store's data has them: its own claim, or
 * else its pipeline's, by the same rule (`factRow`); Build date read from its
 * Status claim, never a claim of its own. Data that already words them
 * (store's, through to-network.ts) is left as it is.
 */
export function withDerivedRows<
  S extends Pick<ParsedSection, "claims" | "values" | "pipelineId">,
>(
  section: S,
  pipelines: readonly Pick<ParsedPipeline, "id" | "claims">[],
  w: NetworkWords = GAS_WORDS
): S {
  const claims = section.claims
  // Store's detail words these rows itself: its other claims carry entries.
  const worded = claims?.some(
    (c) => c.entries && !DERIVED_ROWS.includes(c.attribute)
  )
  if (claims === undefined || worded) return section
  const line = pipelines.find((p) => p.id === section.pipelineId)
  const rows = ["Owner", "Operator"].map((attribute): Claim => {
    // A row read from the pipeline before is not the section's own.
    const own = claims.find((c) => c.attribute === attribute && !c.fromPipeline)
    const said = own?.value
      ? [{ value: own.value, valid: own.valid ?? null }]
      : []
    // Only the pipeline's claims of this attribute that have a value.
    const lineClaims = (line?.claims ?? []).flatMap((c) =>
      c.attribute === attribute && c.value !== null
        ? [{ ...c, value: c.value }]
        : []
    )
    const row = factRow(
      FROM_PIPELINE_KEYS[attribute],
      said,
      line ? lineClaims.map((c) => ({ value: c.value, valid: c.valid })) : null,
      w
    )
    // A row from the pipeline: only when there is one (factRow had its claims).
    if (row.fromPipeline && line) {
      return {
        attribute,
        value: row.value,
        citations: lineClaims.flatMap((c) => c.citations),
        proposals: own?.proposals ?? [],
        ...(row.notice ? { notice: row.notice } : {}),
        fromPipeline: true,
        entries: [
          ...lineClaims.map((c) => ({
            ...(c.id ? { id: c.id } : {}),
            value: c.value,
            state: "accepted" as const,
            ...(c.valid ? { valid: c.valid } : {}),
            ...(c.madeAt ? { madeAt: c.madeAt } : {}),
            fromPipeline: line.id,
            replaced: [],
            citations: c.citations,
          })),
          // The section's own proposals stay its own, to be decided there.
          ...(own?.proposals ?? []).map((p) => ({
            ...(p.id ? { id: p.id } : {}),
            value: p.value,
            state: "proposed" as const,
            ...(p.foundBy ? { foundBy: p.foundBy } : {}),
            replaced: [],
            citations: [p.citation],
          })),
        ],
      }
    }
    const base: Claim = own ?? {
      attribute,
      value: null,
      citations: [],
      proposals: [],
    }
    return row.notice ? { ...base, notice: row.notice } : base
  })
  const rest = claims.filter(
    (c) =>
      c.attribute !== "Owner" &&
      c.attribute !== "Operator" &&
      c.attribute !== "Build date"
  )
  const name = rest.filter((c) => c.attribute === "Name")
  const next = [...name, ...rows, ...rest.filter((c) => c.attribute !== "Name")]
  // Build date sits after Last seen, or before Geometry, as store's rows do.
  const at = next.findIndex((c) => c.attribute === "Last seen")
  const before = next.findIndex((c) => c.attribute === "Geometry")
  next.splice(
    at !== -1 ? at + 1 : before !== -1 ? before : next.length,
    0,
    buildDateClaim(claims.find((c) => c.attribute === "Status"))
  )
  return { ...section, claims: next, values: claimValues(next) }
}

/**
 * Build date read from a section's Status claim given in full, by the same
 * rule as store's data (`buildDateOf`). A status every citation of which is
 * a map is cited only to a map.
 */
function buildDateClaim(status: Claim | undefined): Claim {
  const said = (status ? entriesOf(status) : [])
    .filter((e) => e.state === "accepted")
    .map((e) => ({
      value: e.value,
      valid: e.valid ?? null,
      mapOnly: e.citations.every(
        (c) => c.sourceKind === "map_sheet" || c.role === "map_shows"
      ),
      e,
    }))
  const read = buildDateOf(said)
  if (!read) {
    return {
      attribute: "Build date",
      value: null,
      citations: [],
      proposals: [],
    }
  }
  return {
    attribute: "Build date",
    value: read.value,
    citations: read.from.flatMap((x) => x.e.citations),
    proposals: [],
    entries: read.from.map((x) => ({
      ...x.e,
      value: statusWords(x.e.value),
    })),
  }
}

const proposedPath = z.object({
  id: z.string().min(1),
  sectionId: z.string().min(1).nullable(),
  editionIds: z.array(z.string().min(1)).min(1),
  geometry,
})

const note = z.object({
  id: z.string().min(1),
  number: z.number().int().positive(),
  sectionId: z.string().min(1),
  position,
  text: z.string().min(1),
  quote: z.string().min(1).optional(),
  source: z.string().min(1).optional(),
})

/**
 * A thing on screen finer than a section, which a question can be about and
 * an answer can rest on: a claim of a section or a pipeline, one source under
 * a section's claim, or something proposed and not decided.
 */
export const agentRef = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("claim"),
    owner: z.enum(["section", "pipeline"]),
    ownerId: z.string().min(1),
    attribute: z.string().min(1),
    /** Which claim when an attribute has one per period. */
    index: z.number().int().min(0).optional(),
  }),
  z.object({
    kind: z.literal("citation"),
    sectionId: z.string().min(1),
    attribute: z.string().min(1),
    index: z.number().int().min(0),
  }),
  z.object({
    kind: z.literal("proposal"),
    sectionId: z.string().min(1),
    what: z.enum(["value", "end", "cut", "pipeline"]),
    /** The attribute it waits on: "Owner", "Last seen", "Pipeline". */
    attribute: z.string().min(1),
    /** The proposal's id, or a candidate's index on the claim. */
    key: z.string().min(1),
  }),
])

/**
 * One statement of an answer and what in store it rests on. A statement
 * with nothing to rest on says that store does not say.
 */
const statement = z.object({
  text: z.string().min(1),
  refs: z.array(agentRef).default([]),
})

const threadItem = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("marker"),
    text: z.string().min(1),
    separator: z.boolean().default(false),
  }),
  z.object({
    kind: z.literal("user"),
    text: z.string().min(1),
    attachment: z
      .object({
        sectionId: z.string().min(1),
        attribute: z.string().min(1).optional(),
      })
      .optional(),
  }),
  z.object({
    kind: z.literal("assistant"),
    text: z.string().min(1),
    /** An answer from store: each statement with the claims it rests on. */
    statements: z.array(statement).default([]),
    noteIds: z.array(z.string().min(1)).default([]),
    proposal: z
      .object({
        sectionId: z.string().min(1),
        attribute: z.string().min(1),
      })
      .optional(),
  }),
])

/**
 * One change in a network's History: who made it, when, what it did to
 * which thing. Only the sample holds a history yet; store serves none.
 */
const historyEntry = z.object({
  id: z.string().min(1),
  at: z.iso.datetime({ offset: true }),
  who: z.object({
    kind: z.enum(["person", "agent", "you"]),
    name: z.string().min(1).optional(),
  }),
  verb: z.enum(["set", "added", "removed"]),
  fact: z.string().min(1).optional(),
  thing: z.object({
    kind: z.enum(["section", "pipeline"]),
    id: z.string().min(1),
  }),
  /** Where a section was added or removed: its pipeline. */
  to: z
    .object({ kind: z.literal("pipeline"), id: z.string().min(1) })
    .optional(),
  value: z.string().min(1).optional(),
})

export const networkSchema = z
  .object({
    version: z.union([z.literal(1), z.literal(2)]),
    name: z.string().min(1),
    /** Which of store's networks this is; natural gas when it does not say. */
    network: z.enum(NETWORK_KEYS).optional(),
    editions: z.array(edition).min(1),
    pipelines: z.array(pipeline),
    sections: z.array(sectionWithValues),
    proposedPaths: z.array(proposedPath).default([]),
    notes: z.array(note).default([]),
    agentThread: z.array(threadItem).default([]),
    history: z.array(historyEntry).default([]),
  })
  .superRefine((n, ctx) => {
    const unique = (items: { id: string }[], path: string) => {
      const seen = new Set<string>()
      items.forEach((item, i) => {
        if (seen.has(item.id)) {
          ctx.addIssue({
            code: "custom",
            message: `Duplicate id "${item.id}".`,
            path: [path, i, "id"],
          })
        }
        seen.add(item.id)
      })
      return seen
    }
    const editionIds = unique(n.editions, "editions")
    const pipelineIds = unique(n.pipelines, "pipelines")
    const sectionIds = unique(n.sections, "sections")
    unique(n.proposedPaths, "proposedPaths")
    unique(n.notes, "notes")

    const checkEditions = (ids: string[], path: (string | number)[]) =>
      ids.forEach((id, j) => {
        if (!editionIds.has(id)) {
          ctx.addIssue({
            code: "custom",
            message: `No edition with id "${id}".`,
            path: [...path, "editionIds", j],
          })
        }
      })

    n.sections.forEach((s, i) => {
      if (s.pipelineId !== null && !pipelineIds.has(s.pipelineId)) {
        ctx.addIssue({
          code: "custom",
          message: `No pipeline with id "${s.pipelineId}".`, // words: the file's own
          path: ["sections", i, "pipelineId"],
        })
      }
      checkEditions(s.editionIds, ["sections", i])
      unique(s.proposedEnds, `sections.${i}.proposedEnds`)
      s.proposedMemberships.forEach((m, j) => {
        if (!pipelineIds.has(m.pipelineId)) {
          ctx.addIssue({
            code: "custom",
            message: `No pipeline with id "${m.pipelineId}".`, // words: the file's own
            path: ["sections", i, "proposedMemberships", j, "pipelineId"],
          })
        }
      })
    })
    n.proposedPaths.forEach((p, i) => {
      if (p.sectionId !== null && !sectionIds.has(p.sectionId)) {
        ctx.addIssue({
          code: "custom",
          message: `No section with id "${p.sectionId}".`,
          path: ["proposedPaths", i, "sectionId"],
        })
      }
      checkEditions(p.editionIds, ["proposedPaths", i])
    })
    n.notes.forEach((note, i) => {
      if (!sectionIds.has(note.sectionId)) {
        ctx.addIssue({
          code: "custom",
          message: `No section with id "${note.sectionId}".`,
          path: ["notes", i, "sectionId"],
        })
      }
    })
  })
  .transform((n) => ({
    ...n,
    sections: n.sections.map((s) =>
      withDerivedRows(s, n.pipelines, wordsOf(n))
    ),
  }))

/**
 * A section's detail as store gives it when the section is opened: its claims
 * with their citations and proposals, and its proposed ends in full.
 */
export const sectionDetailSchema = z.object({
  claims: z.array(claim),
  proposedEnds: z.array(proposedEnd),
  /** Links to other sections; the sample has none. */
  links: z.array(sectionLink).optional(),
  firstTracer: z.string().min(1).nullable().optional(),
})

export type SectionDetail = z.infer<typeof sectionDetailSchema>
export type SectionLink = z.infer<typeof sectionLink>

export type Network = z.infer<typeof networkSchema>
export type Edition = Network["editions"][number]
export type Pipeline = Network["pipelines"][number]
export type Section = Network["sections"][number]
export type Claim = NonNullable<Section["claims"]>[number]
export type ClaimValue = z.infer<typeof claimValue>
export type Citation = Claim["citations"][number]
export type Proposal = Claim["proposals"][number]
export type ClaimEntry = z.infer<typeof claimEntry>
export type ProposedEnd = Section["proposedEnds"][number]
export type CitationRole = (typeof citationRoles)[number]
export type ThreadItem = Network["agentThread"][number]
export type HistoryEntry = Network["history"][number]
export type AgentRef = z.infer<typeof agentRef>
export type Geometry = Section["geometry"]
export type Position = z.infer<typeof position>

export class FixtureError extends Error {
  readonly detail: string
  constructor(message: string, detail = "") {
    super(message)
    this.name = "FixtureError"
    this.detail = detail
  }
}

/** Parse unknown JSON into a Network, or throw a FixtureError that says what is wrong. */
export function parseNetwork(input: unknown): Network {
  const result = networkSchema.safeParse(input)
  if (!result.success) {
    throw new FixtureError(
      "The fixture file does not match the format.",
      z.prettifyError(result.error)
    )
  }
  return result.data
}
