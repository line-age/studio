import { z } from "zod"

import { factLabel, lineFacts, statedFacts } from "@/data/fact-catalogue"
import {
  GAS_WORDS,
  networkKey,
  wordsOf,
  type NetworkWords,
} from "@/data/network-words"
import { buildDateOf, factRow, FROM_PIPELINE_KEYS, numberOf } from "../facts"
import { shortId } from "../short-id"
import { shownBy, statusWords, yearOf } from "../evidence"
import { tracedWords } from "../traced-words"
import {
  citationRoles,
  parseNetwork,
  type ClaimEntry,
  type ClaimValue,
  type Network,
  type Pipeline,
  type Section,
  type SectionLink,
} from "../schema"
import {
  StoreError,
  type StoreAccepted,
  type StoreCitation,
  type StoreClaim,
  type StoreFeature,
  type StoreLink,
  type StoreSectionRow,
} from "./client"

/*
 * Store's answers turned into the Network the screen draws. Pure: no fetch.
 *
 * Two layers. The summary (`toSummary`) comes from store's list of sections
 * and the links of the network, with no request per section: every section's
 * route, the value of each claim row and how many proposals wait on it. The
 * detail (`toDetail`) is one section's claims with their citations and
 * proposals, read when the section is opened. Both word a value through the
 * same functions below, so the list and the panel never disagree.
 *
 * What store says and what Studio shows:
 *  - A map sheet that shows a section is an edition; its year is the sheet's
 *    date.
 *  - The sheet a section's route is cited to is where it is first seen. The
 *    section is in that edition and every later one. That year is when a map
 *    first shows the line, not when it was built.
 *  - Build date has no claims of its own: it is read from the section's
 *    status claims "under construction" and "operational", never from one a
 *    map alone supports (facts.ts, buildDateOf).
 *  - Only accepted claims with a citation are shown as values. A candidate
 *    claim is a proposal. No accepted claim means Unknown; nothing is filled
 *    in.
 *  - A section's claims are store's scope: its own, and those it has through
 *    a confirmed link (a line traced as gone that a person matched to it, the
 *    section it was split from). Two sections never become one: such a claim
 *    stays the other feature's, and its citations say where it comes from.
 *  - A citation keeps what it does for the claim (its role) and, for a map,
 *    the date the map is as of. For a map reading, store's locator is the
 *    trace file, not a place on the map, so it is kept apart as `file`.
 *  - A map only says a line was drawn. Store's "operational", cited to a map
 *    that shows the line, is worded "Shown by <the map's date>".
 *  - A line traced as gone (a removal) is never a section here: it is in no
 *    list and no count. A proposed same_as link to one is a proposed end of
 *    the section it runs along; a proposed overlaps link is a proposed cut.
 *    Neither changes the section: the geometry stays the route as traced, and
 *    Last seen stays Unknown until a person confirms the link in store. Then
 *    it is cited to both maps.
 *  - Who proposed a link is shown only when it is a tool. In the list the one
 *    person named is a section's tracer (the owner, 2026-11-19): store's list
 *    gives who asserted its route, and the Traced by filter reads it. A
 *    section's detail names who found, accepted or set each claim, for the
 *    fact window only (the owner, 2026-11-29).
 *  - A line is a pipeline. A section confirmed part of a line is in that
 *    pipeline; a part_of link that is only proposed is a proposed
 *    membership and changes nothing. A pipeline's name, owner and operator
 *    are the line's own accepted claims, each with its period. A section
 *    carries no owner here: an owner claim store holds on a section is not
 *    shown.
 */

type InputNetwork = Parameters<typeof parseNetwork>[0]

type Role = (typeof citationRoles)[number]

interface Citation {
  id?: string
  source: string
  role?: Role
  asOf?: string
  locator?: string
  file?: string
  quote?: string
  url?: string
  archiveUrl?: string
  sourceId?: string
  sourceKind?: string
  inheritedFrom?: string
}

interface Claim {
  id?: string
  attribute: string
  value: string | null
  valid?: string
  madeAt?: string
  citations: Citation[]
  proposals: { id?: string; value: string; citation: Citation }[]
  entries?: ClaimEntry[]
  uncited?: number
  notice?: string
  fromPipeline?: true
}

type Geometry = ReturnType<typeof lineGeometry>

interface ProposedEnd {
  id: string
  kind: "end" | "cut"
  otherSectionId: string
  score: number
  proposer?: string
  geometry?: Geometry
  citations: Citation[]
}

/**
 * What a section shows once it is opened: its claims, and its proposed ends
 * in full. The loader checks it against schema.ts's `sectionDetailSchema`.
 */
interface Detail {
  claims: Claim[]
  proposedEnds: ProposedEnd[]
  links: SectionLink[]
  firstTracer: string | null
}

/** The attributes Studio lists for a section, in order, and store's key for each. */
const ATTRIBUTES: { attribute: string; key: string | null }[] = [
  // Name only when the section holds a name claim: it stands in its heading.
  ...statedFacts().map((key) => ({ attribute: factLabel(key), key })),
  { attribute: "Status", key: "status" },
  { attribute: "First seen", key: null },
  { attribute: "Last seen", key: null },
  { attribute: "Build date", key: null },
  { attribute: "Geometry", key: "route" },
]

/**
 * The reader's own day of a time store gives, as "2026-12-19": a claim made at
 * 23:49 UTC is the next day in Europe, as History's clock says it.
 */
export function localDay(at: string): string {
  const when = new Date(at)
  if (at.length <= 10 || Number.isNaN(when.getTime())) return at.slice(0, 10)
  const two = (n: number) => String(n).padStart(2, "0")
  return `${when.getFullYear()}-${two(when.getMonth() + 1)}-${two(when.getDate())}`
}

const ATTRIBUTE_KEYS = new Map([
  ...lineFacts().map((key): [string, string | null] => [factLabel(key), key]),
  ...ATTRIBUTES.map((a): [string, string | null] => [a.attribute, a.key]),
])

/** The attributes listed on a network: no other network's facts. */
const listedFor = (network: string) => {
  const own = new Set(statedFacts(network))
  const any = new Set(statedFacts())
  return ATTRIBUTES.filter(
    ({ key }) => key === null || own.has(key) || !any.has(key)
  )
}

/** Store's attribute_key for a section attribute Studio shows; null when the
 * attribute is narrative or computed and has no claim of its own to write. */
export function attributeStoreKey(attribute: string): string | null {
  return ATTRIBUTE_KEYS.get(attribute) ?? null
}

const isRole = (role: string): role is Role =>
  citationRoles.some((known) => known === role)

/** A map reading: the sheet shows the line or leaves it out. */
const isMapReading = (c: StoreCitation) =>
  c.source_kind === "map_sheet" &&
  (c.role === "map_shows" || c.role === "map_omits")

const toCitation = (
  c: StoreCitation,
  inheritedFrom?: string | null
): Citation => ({
  ...(c.id ? { id: c.id } : {}),
  source: c.source_title,
  ...(isRole(c.role) ? { role: c.role } : {}),
  ...(c.source_kind === "map_sheet" && c.as_of_edtf
    ? { asOf: c.as_of_edtf }
    : {}),
  ...(c.locator
    ? isMapReading(c)
      ? { file: c.locator }
      : { locator: c.locator }
    : {}),
  ...(c.quote ? { quote: c.quote } : {}),
  ...(c.identifier ? { identifier: c.identifier } : {}),
  ...(typeof c.confidence === "number" && c.confidence >= 0 && c.confidence <= 1
    ? { confidence: c.confidence }
    : {}),
  ...(c.url ? { url: c.url } : {}),
  ...(c.archive_url ? { archiveUrl: c.archive_url } : {}),
  sourceId: c.source_id,
  sourceKind: c.source_kind,
  ...(inheritedFrom ? { inheritedFrom } : {}),
})

/** The year of a map sheet a citation names; null for anything else. */
const sheetYear = (c: StoreCitation): number | null =>
  c.source_kind === "map_sheet" ? yearOf(c.as_of_edtf) : null

/*
 * One accepted claim, as both layers have it: store's list gives it raw and
 * without citations; a feature's detail gives it with them. Worded here only.
 */
interface Stated {
  id?: string
  key: string
  text: string | null
  num: number | null
  unit: string | null
  /** A route claim's line in words; its value is the line itself. */
  line: string | null
  valid: string | null
  createdAt: string | null
  /** The earliest date of a map sheet cited as showing the line. */
  shownAsOf: string | null
  /** Another feature's claim the section has through a confirmed link. */
  inherited: boolean
}

/** Code-unit order, as store sorts these dates ("1929" before "1929-08"). */
const earliest = (dates: readonly string[]): string | null =>
  dates.length === 0 ? null : dates.reduce((a, b) => (b < a ? b : a))

/** A route claim's line in words, or null when it holds none Studio can draw. */
function lineWords(c: StoreClaim): string | null {
  if (c.attribute_key !== "route" || !c.value_geom) return null
  return lineShape.safeParse(c.value_geom).success
    ? tracedWords(lineGeometry(c.value_geom, c.id ?? ""))
    : null
}

/** `line`: the section's line in words, which the list gives apart from its claims. */
const statedFromRow = (
  key: string,
  c: StoreAccepted,
  line: string | null = null
): Stated => ({
  id: c.claim_id,
  key,
  text: c.value_text ?? null,
  num: c.value_num ?? null,
  unit: c.value_unit ?? null,
  line: key === "route" ? line : null,
  valid: c.valid_edtf ?? null,
  createdAt: c.created_at ?? null,
  shownAsOf: c.shown_as_of ?? null,
  inherited: Boolean(c.inherited_from),
})

const statedFromClaim = (c: StoreClaim, inherited = false): Stated => ({
  inherited,
  ...(c.id ? { id: c.id } : {}),
  key: c.attribute_key,
  text: c.value_text ?? null,
  num: c.value_num ?? null,
  unit: c.value_unit ?? null,
  line: lineWords(c),
  valid: c.valid_edtf ?? null,
  createdAt: c.created_at ?? null,
  shownAsOf: earliest(
    c.citations.flatMap((x) =>
      x.role === "map_shows" && x.source_kind === "map_sheet" && x.as_of_edtf
        ? [x.as_of_edtf]
        : []
    )
  ),
})

/** A claim's value as words; null when it has none Studio can show. */
function valueOf(c: Stated): string | null {
  if (c.key === "route") return c.line
  if (c.num !== null) {
    return [String(c.num), c.unit].filter(Boolean).join(" ")
  }
  // Store keeps text as written: one of only spaces says nothing.
  const text = c.text?.trim()
  return text ? text : null
}

/**
 * A status as a map can support it. "operational" cited to a map that shows
 * the line says only that the line was drawn by that map's date.
 */
function statusRowWords(c: Stated): string | null {
  const text = valueOf(c)
  if (text !== "operational" || c.shownAsOf === null) return text
  return shownBy({ source: "", role: "map_shows", asOf: c.shownAsOf }) ?? text
}

const wordsFor = (key: string) => (key === "status" ? statusRowWords : valueOf)

/**
 * The accepted claims behind one claim row that have words to show: the
 * section's own first, then those from its history, each as given (newest
 * first). The route is the section's own newest only: that is the line drawn,
 * and a line traced as gone has a route of its own, which is not this section's.
 */
function claimsOf(key: string, stated: readonly Stated[]): Stated[] {
  const words = wordsFor(key)
  const own = stated.filter((c) => !c.inherited && words(c) !== null)
  if (key === "route") return own.slice(0, 1)
  return [...own, ...stated.filter((c) => c.inherited && words(c) !== null)]
}

/**
 * One claim row's value from the claims behind it: what holds now (the
 * latest, or every owner together), and the sentence of a contradiction
 * when two of them disagree. One claim behind the value: its id and period
 * can be shown.
 */
function wordRow(
  key: string,
  shown: readonly Stated[],
  pipeline: readonly Said[] | null = null,
  w: NetworkWords = GAS_WORDS
) {
  return {
    ...factRow(key, saidOf(key, shown), pipeline, w),
    only: shown.length === 1 ? shown[0] : undefined,
  }
}

/** Claims as the row's rules read them: their words, period and number. */
function saidOf(key: string, shown: readonly Stated[]) {
  const words = wordsFor(key)
  return shown.flatMap((c) => {
    const value = words(c)
    return value === null
      ? []
      : [{ value, valid: c.valid, num: c.num, unit: c.unit }]
  })
}

/** A claim's value and period as words, as the row's rules read them. */
type Said = { value: string; valid?: string | null }

const newest = <T extends { created_at?: string | null }>(claims: T[]) =>
  [...claims].sort((a, b) =>
    (b.created_at ?? "").localeCompare(a.created_at ?? "")
  )

/** First seen, from the years of the sheets that show the route. */
const firstSeenWords = (years: readonly number[]) =>
  years.length > 0 ? `${Math.min(...years)} edition` : null

/** Last seen, once a person confirmed which map no longer shows the line. */
const lastSeenWords = (years: readonly number[], gone: number | null) =>
  years.length > 0 && gone !== null
    ? `${Math.max(...years)} edition, not on ${gone}`
    : null

// A point is two ordinates or more (store may carry a third).
const point = z.array(z.number()).min(2)
const lineShape = z.discriminatedUnion("type", [
  z.object({ type: z.literal("LineString"), coordinates: z.array(point) }),
  z.object({
    type: z.literal("MultiLineString"),
    coordinates: z.array(z.array(point)),
  }),
])

/**
 * [x, y] pairs only: store may carry a third ordinate, the map does not.
 * `onePart`: a multi of one line is that line. Store's list sends every row
 * as a multi; the route it was made from is kept as it was traced.
 */
function lineGeometry(geom: unknown, featureId: string, onePart = false) {
  const g = lineShape.safeParse(geom)
  const flat = (line: number[][]) =>
    line.map(([x, y]): [number, number] => [x, y])
  if (g.success && g.data.type === "LineString") {
    return {
      type: "LineString" as const,
      coordinates: flat(g.data.coordinates),
    }
  }
  if (g.success && g.data.type === "MultiLineString") {
    const lines = g.data.coordinates.map(flat)
    return onePart && lines.length === 1
      ? { type: "LineString" as const, coordinates: lines[0] }
      : { type: "MultiLineString" as const, coordinates: lines }
  }
  throw new StoreError(
    "unreadable",
    `Section ${featureId}: its route is not a line Studio can draw.`
  )
}

const acceptedOf = (claims: readonly StoreClaim[], key: string) =>
  newest(
    claims.filter((c) => c.attribute_key === key && c.status === "accepted")
  )

/** The links that say a line traced as gone runs along a section. */
const END_RELATIONS: Record<string, "end" | "cut"> = {
  same_as: "end",
  overlaps: "cut",
}

/** The name of whoever proposed a link, when that is a tool; never a person's. */
const toolName = (link: StoreLink): string | undefined =>
  link.asserted_by_name &&
  link.asserted_by_kind != null &&
  link.asserted_by_kind !== "person"
    ? link.asserted_by_name
    : undefined

/** A candidate claim with a value and a source, as a proposal. */
const proposalsOf = (claims: readonly StoreClaim[], key: string) =>
  claims
    .filter((c) => c.attribute_key === key && c.status === "candidate")
    .flatMap((c) => {
      const value = valueOf(statedFromClaim(c))
      return value !== null && c.citations.length > 0
        ? [
            {
              ...(c.id ? { id: c.id } : {}),
              value,
              citation: toCitation(c.citations[0]),
            },
          ]
        : []
    })

/** What store holds beside the sections' rows. */
interface StoreExtras {
  /** same_as, overlaps and part_of links of the network, any status. */
  links?: readonly StoreLink[]
  /** The line features: the pipelines. */
  lines?: readonly StoreFeature[]
  /** Which of store's networks the rows are of. */
  network?: string
}

/**
 * The network from store's list: every section with its route, the value of
 * each claim row and the proposals waiting, and the pipelines. No section's
 * claims or citations: those are its detail (`toDetail`).
 */
export function toSummary(
  name: string,
  rows: readonly StoreSectionRow[],
  { links = [], lines = [], network }: StoreExtras = {}
): Network {
  const w = wordsOf({ network })
  // One section per section id, whatever rows store draws it as: a proposed
  // cut makes pieces, each its own row.
  const bySection = new Map<string, StoreSectionRow[]>()
  for (const row of rows) {
    const held = bySection.get(row.section_id)
    if (held) held.push(row)
    else bySection.set(row.section_id, [row])
  }

  // Editions: one per year of the sheets that show a section.
  const years = [
    ...new Set([...bySection.values()].flatMap((r) => r[0].shown_years)),
  ].sort((a, b) => a - b)
  const editions = years.map((year) => ({
    id: `ed-${year}`,
    year,
    label: `${year} edition`,
  }))
  if (editions.length === 0) {
    throw new StoreError(
      "unreadable",
      bySection.size === 0
        ? "Store has no sections for this network. Has the import been run?"
        : "No section in store cites a map sheet, so there are no editions to show."
    )
  }

  const sectionIds = new Set(bySection.keys())
  const proposedEnds = new Map<string, ProposedEnd[]>()
  const proposedIn = new Map<
    string,
    { id: string; pipelineId: string; score: number; proposer?: string }[]
  >()
  const confirmedIn = new Map<string, string>()
  const membershipOf = new Map<string, string>()
  const score = (link: StoreLink) => Math.min(1, Math.max(0, link.score ?? 0))
  for (const link of links) {
    const fromSection = sectionIds.has(link.from_feature_id)
    // Only links between a section and something that is not one.
    if (fromSection === sectionIds.has(link.to_feature_id)) continue
    const [sectionId, otherId] = fromSection
      ? [link.from_feature_id, link.to_feature_id]
      : [link.to_feature_id, link.from_feature_id]
    const proposer = toolName(link)
    const kind = END_RELATIONS[link.relation]
    if (kind !== undefined && link.status === "proposed") {
      proposedEnds.set(sectionId, [
        ...(proposedEnds.get(sectionId) ?? []),
        {
          id: link.id,
          kind,
          otherSectionId: otherId,
          score: score(link),
          ...(proposer ? { proposer } : {}),
          citations: [],
        },
      ])
    }
    if (link.relation !== "part_of") continue
    if (link.status === "confirmed") {
      confirmedIn.set(sectionId, otherId)
      membershipOf.set(sectionId, link.id)
    }
    if (link.status !== "proposed") continue
    proposedIn.set(sectionId, [
      ...(proposedIn.get(sectionId) ?? []),
      {
        id: link.id,
        pipelineId: otherId,
        score: score(link),
        ...(proposer ? { proposer } : {}),
      },
    ])
  }

  const pipelineOf = (sectionId: string) =>
    bySection.get(sectionId)?.[0].line_id ?? confirmedIn.get(sectionId) ?? null
  const lineById = new Map(lines.map((line) => [line.id, line]))
  const pipelineIds = [
    ...new Set([
      ...[...sectionIds].flatMap((id) => pipelineOf(id) ?? []),
      ...[...proposedIn.values()].flat().map((p) => p.pipelineId),
    ]),
  ]
  const pipelines = pipelineIds.map((id) => {
    const line = lineById.get(id)
    const claims: Claim[] = line
      ? lineFacts(network).flatMap((key) => {
          const attribute = factLabel(key)
          const stated = acceptedOf(line.claims, key).filter(
            (c) =>
              c.citations.length > 0 && valueOf(statedFromClaim(c)) !== null
          )
          const proposals = proposalsOf(line.claims, key)
          // One row per accepted claim: an owner that changed is two rows,
          // each with its period. Candidates wait on the first row.
          const own: Claim[] = stated.map((c, index) => ({
            ...(c.id ? { id: c.id } : {}),
            attribute,
            value: valueOf(statedFromClaim(c)),
            ...(c.valid_edtf ? { valid: c.valid_edtf } : {}),
            ...(c.created_at ? { madeAt: localDay(c.created_at) } : {}),
            citations: c.citations.map((x) => toCitation(x)),
            proposals: index === 0 ? proposals : [],
          }))
          return own.length > 0
            ? own
            : proposals.length > 0
              ? [{ attribute, value: null, citations: [], proposals }]
              : []
        })
      : []
    const named = claims.find((c) => c.attribute === "Name" && c.value)?.value
    return {
      id,
      code: shortId(id),
      name: named ?? (line?.label ? line.label : null),
      claims,
    }
  })

  const pipelineClaimsOf = new Map(pipelines.map((p) => [p.id, p.claims]))
  const sections = [...bySection.entries()].map(([id, held]) => {
    const own = held.find((r) => r.row_id === id) ?? held[0]
    const route = own.whole_route ?? own.geometry
    if (!route) {
      throw new StoreError(
        "unreadable",
        `Section ${id} is drawn by store but has no route.`
      )
    }
    const endYear = own.end_status === "confirmed" ? yearOf(own.time_end) : null
    const geometry = lineGeometry(route, id, own.whole_route == null)
    const lineClaim = own.accepted.route?.find((c) => !c.inherited_from)
    const values = rowValues(
      own,
      pipelineClaimsOf.get(pipelineOf(id) ?? "") ?? null,
      w,
      networkKey({ network }),
      tracedWords(geometry)
    )
    const named = values.find((v) => v.attribute === "Name" && !v.fromPipeline)
    return {
      id,
      code: shortId(id),
      name: named?.value ?? (own.label ? own.label : null),
      pipelineId: pipelineOf(id),
      ...(membershipOf.has(id) ? { membershipId: membershipOf.get(id) } : {}),
      proposedMemberships: proposedIn.get(id) ?? [],
      editionIds: editionsOf(editions, own.shown_years, endYear),
      geometry,
      ...(lineClaim ? { lineClaimId: lineClaim.claim_id } : {}),
      values,
      proposedEnds: proposedEnds.get(id) ?? [],
      ...(own.created_at ? { addedAt: localDay(own.created_at) } : {}),
      ...(own.traced_by ? { tracedBy: own.traced_by } : {}),
    }
  })

  return parsed({
    version: 2,
    name,
    ...(network ? { network } : {}),
    editions,
    pipelines,
    sections,
  })
}

/**
 * The editions that show a section: from the first that shows it to the last
 * before a confirmed end. With no sheet behind its route the section is shown
 * in every edition and its First seen is Unknown.
 */
function editionsOf(
  editions: readonly { id: string; year: number }[],
  shown: readonly number[],
  endYear: number | null
): string[] {
  const first = shown.length > 0 ? Math.min(...shown) : null
  const ids = editions
    .filter(
      (e) =>
        (first === null || e.year >= first) &&
        (endYear === null || e.year <= endYear)
    )
    .map((e) => e.id)
  return ids.length > 0 ? ids : [editions[0].id]
}

/**
 * Build date from the accepted status claims behind the Status row, as
 * facts.ts reads it. A status with a map's date counts as cited only to a
 * map: store's list says no more than that (decision 3).
 */
function buildDateFrom(stated: readonly Stated[]) {
  const said = claimsOf("status", stated).flatMap((c) =>
    c.text
      ? [{ value: c.text, valid: c.valid, mapOnly: c.shownAsOf !== null, c }]
      : []
  )
  const read = buildDateOf(said)
  return read ? { value: read.value, from: read.from.map((x) => x.c) } : null
}

/** A list row's value and notice, as the detail words them. */
function rowWords(
  key: string,
  stated: readonly Stated[],
  pipeline: readonly Said[] | null,
  w: NetworkWords
) {
  const claims = claimsOf(key, stated)
  const { value, notice, fromPipeline } = wordRow(key, claims, pipeline, w)
  return {
    value,
    ...(notice ? { notice } : {}),
    ...(fromPipeline ? { fromPipeline } : {}),
    ...numberOf(key, saidOf(key, claims)),
  }
}

/** What a pipeline says of a fact a section may read from it; null for any other. */
function pipelineSaid(
  claims:
    | readonly { attribute: string; value: string | null; valid?: string }[]
    | null,
  attribute: string
): Said[] | null {
  if (claims === null || !(attribute in FROM_PIPELINE_KEYS)) return null
  return claims.flatMap((c) =>
    c.attribute === attribute && c.value !== null
      ? [{ value: c.value, valid: c.valid ?? null }]
      : []
  )
}

/**
 * The value of each claim row from store's list row. `pipeline` is the
 * claims of the section's pipeline, as the pipeline shows them; null when it
 * is in none.
 */
function rowValues(
  row: StoreSectionRow,
  pipeline: Pipeline["claims"] | null,
  w: NetworkWords,
  network: string,
  line: string
): ClaimValue[] {
  const holdsName =
    (row.accepted.name ?? []).length > 0 || (row.candidates.name ?? 0) > 0
  return listedFor(network)
    .filter(({ attribute }) => attribute !== "Name" || holdsName)
    .map(({ attribute, key }) => {
      if (attribute === "First seen") {
        return {
          attribute,
          value: firstSeenWords(row.shown_years),
          proposals: 0,
        }
      }
      if (attribute === "Last seen") {
        return {
          attribute,
          value: lastSeenWords(row.shown_years, row.gone_year ?? null),
          proposals: 0,
        }
      }
      if (attribute === "Build date") {
        const stated = (row.accepted.status ?? []).map((c) =>
          statedFromRow("status", c)
        )
        return {
          attribute,
          value: buildDateFrom(stated)?.value ?? null,
          proposals: 0,
        }
      }
      if (key === null) return { attribute, value: null, proposals: 0 }
      const stated = (row.accepted[key] ?? []).map((c) =>
        statedFromRow(key, c, line)
      )
      const words = rowWords(key, stated, pipelineSaid(pipeline, attribute), w)
      return {
        attribute,
        ...words,
        proposals: row.candidates[key] ?? 0,
      }
    })
}

/**
 * One section's detail from its feature: its claims with their citations and
 * proposals, and its proposed ends in full from the lines traced as gone
 * they point at. `section` is the section as the summary has it.
 */
export function toDetail(
  feature: StoreFeature,
  section: Pick<Section, "proposedEnds">,
  {
    removals = [],
    pipeline = null,
    isSection = () => false,
    words: w = GAS_WORDS,
    network = "gas",
  }: {
    /** The words of the section's network. */
    words?: NetworkWords
    network?: string
    /** The lines traced as gone its proposed ends point at. */
    removals?: readonly StoreFeature[]
    /** The section's pipeline as the network has it; null when it is in none. */
    pipeline?: Pick<Pipeline, "id" | "claims"> | null
    /** Whether a feature is a section of the network: only those are its links. */
    isSection?: (id: string) => boolean
  } = {}
): Detail {
  // In scope: the section's own claims and those it has through confirmed
  // links, which stay the other feature's (store names it on each).
  const inScope = [...feature.claims, ...feature.inherited_claims]
  const cite = (claim: StoreClaim) =>
    claim.citations.map((x) => toCitation(x, claim.inherited_from))

  // The route is the section's own: the newest accepted one.
  const route = acceptedOf(feature.claims, "route")[0]
  const shown = (route?.citations ?? []).filter(
    (c) => c.role === "map_shows" && sheetYear(c) !== null
  )
  const shownYears = shown.flatMap((c) => sheetYear(c) ?? [])
  // A line traced as gone that a person matched to the section: the map
  // that leaves it out.
  const gone = inScope.filter(
    (claim) =>
      claim.inherited_from &&
      claim.attribute_key === "status" &&
      claim.status === "accepted" &&
      claim.value_text === "decommissioned"
  )
  const goneCitations = gone.flatMap((claim) =>
    cite({
      ...claim,
      citations: claim.citations.filter(
        (c) => c.role === "map_omits" && sheetYear(c) !== null
      ),
    })
  )
  const goneYears = goneCitations.flatMap((c) => yearOf(c.asOf) ?? [])
  const goneYear = goneYears.length > 0 ? Math.min(...goneYears) : null

  const holdsName =
    inScope.some(
      (c) =>
        c.attribute_key === "name" &&
        c.status === "accepted" &&
        c.citations.length > 0 &&
        valueOf(statedFromClaim(c)) !== null
    ) ||
    feature.claims.some(
      (c) =>
        c.attribute_key === "name" &&
        c.status === "candidate" &&
        c.citations.length > 0 &&
        valueOf(statedFromClaim(c)) !== null
    )
  const claims: Claim[] = listedFor(network)
    .filter(({ attribute }) => attribute !== "Name" || holdsName)
    .map(({ attribute, key }) => {
      if (attribute === "First seen") {
        const value = firstSeenWords(shownYears)
        const first = Math.min(...shownYears)
        return {
          attribute,
          value,
          citations:
            value === null
              ? []
              : shown
                  .filter((c) => sheetYear(c) === first)
                  .map((c) => toCitation(c)),
          proposals: [],
        }
      }
      if (attribute === "Last seen") {
        const value = lastSeenWords(shownYears, goneYear)
        // The last map that shows it, and the next one, which does not.
        const last = shown.find((c) => sheetYear(c) === Math.max(...shownYears))
        return {
          attribute,
          value,
          citations:
            value === null || !last ? [] : [toCitation(last), ...goneCitations],
          proposals: [],
        }
      }
      if (attribute === "Build date") {
        const status = newest(
          inScope.filter(
            (c) =>
              c.attribute_key === "status" &&
              c.status === "accepted" &&
              c.citations.length > 0
          )
        )
        const statedOf = new Map(
          status.map((c) => [statedFromClaim(c, Boolean(c.inherited_from)), c])
        )
        const read = buildDateFrom([...statedOf.keys()])
        const from = (read?.from ?? []).flatMap((s) => statedOf.get(s) ?? [])
        return {
          attribute,
          value: read?.value ?? null,
          citations: from.flatMap(cite),
          proposals: [],
          // Its cards are the status claims it is read from.
          entries: from.map((c) =>
            entryOf(c, statusWords(c.value_text ?? ""), "accepted", inScope)
          ),
        }
      }
      if (key === null) {
        return { attribute, value: null, citations: [], proposals: [] }
      }
      const stated = newest(
        inScope.filter(
          (c) =>
            c.attribute_key === key &&
            c.status === "accepted" &&
            c.citations.length > 0
        )
      )
      const statedOf = new Map(
        stated.map((c) => [statedFromClaim(c, Boolean(c.inherited_from)), c])
      )
      const behind = claimsOf(key, [...statedOf.keys()])
      const fromLine = pipelineSaid(pipeline?.claims ?? null, attribute)
      const { value, only, notice, fromPipeline } = wordRow(
        key,
        behind,
        fromLine,
        w
      )
      // No value of its own: the pipeline's claims that have a value, each its card.
      const line = fromPipeline ? pipeline : null
      const lineClaims = (line?.claims ?? []).flatMap((c) =>
        c.attribute === attribute && c.value !== null
          ? [{ ...c, value: c.value }]
          : []
      )
      const words = wordsFor(key)
      const candidates = feature.claims.filter(
        (c) =>
          c.attribute_key === key &&
          c.status === "candidate" &&
          c.citations.length > 0 &&
          valueOf(statedFromClaim(c)) !== null
      )
      const uncited = inScope.filter(
        (c) =>
          c.attribute_key === key &&
          c.status === "accepted" &&
          c.citations.length === 0 &&
          words(statedFromClaim(c)) !== null
      ).length
      return {
        ...(only?.id ? { id: only.id } : {}),
        attribute,
        ...(only?.valid ? { valid: only.valid } : {}),
        ...(only?.createdAt ? { madeAt: localDay(only.createdAt) } : {}),
        value,
        citations:
          value === null
            ? []
            : fromPipeline
              ? lineClaims.flatMap((c) => c.citations)
              : behind.flatMap((s) => {
                  const claim = statedOf.get(s)
                  return claim ? cite(claim) : []
                }),
        proposals: proposalsOf(feature.claims, key),
        ...(notice ? { notice } : {}),
        ...(fromPipeline ? { fromPipeline } : {}),
        entries: [
          ...behind.flatMap((s) => {
            const claim = statedOf.get(s)
            const said = words(s)
            return claim && said !== null
              ? [entryOf(claim, said, "accepted", inScope)]
              : []
          }),
          ...(line
            ? lineClaims.map((c): ClaimEntry => ({
                ...(c.id ? { id: c.id } : {}),
                value: c.value,
                state: "accepted",
                ...(c.valid ? { valid: c.valid } : {}),
                ...(c.madeAt ? { madeAt: c.madeAt } : {}),
                fromPipeline: line.id,
                replaced: [],
                citations: c.citations,
              }))
            : []),
          ...newest(candidates).flatMap((c) => {
            const proposed = valueOf(statedFromClaim(c))
            return proposed === null
              ? []
              : [entryOf(c, proposed, "proposed", inScope)]
          }),
        ],
        ...(uncited > 0 ? { uncited } : {}),
      }
    })

  const removalById = new Map(removals.map((f) => [f.id, f]))
  const proposedEnds = section.proposedEnds.map((end) => {
    const removal = removalById.get(end.otherSectionId)
    if (!removal) return end
    const gone = acceptedOf(removal.claims, "route")[0]
    const omits = acceptedOf(removal.claims, "status").flatMap((c) =>
      c.citations
        .filter((x) => x.role === "map_omits")
        .map((x) => toCitation(x))
    )
    return {
      ...end,
      ...(gone?.value_geom
        ? { geometry: lineGeometry(gone.value_geom, removal.id) }
        : {}),
      citations: [
        ...(gone?.citations ?? [])
          .filter((x) => x.role === "map_shows")
          .map((x) => toCitation(x)),
        ...omits,
      ],
    }
  })

  return {
    claims,
    proposedEnds,
    links: sectionLinksOf(feature, isSection),
    firstTracer: firstTracerOf(feature.claims),
  }
}

function firstTracerOf(claims: readonly StoreClaim[]): string | null {
  const seen = new Set<StoreClaim>()
  let route = acceptedOf(claims, "route").at(0)
  while (route && !seen.has(route)) {
    seen.add(route)
    const { id } = route
    const before = claims.find(
      (c) =>
        id != null &&
        c.attribute_key === "route" &&
        (c.reviews ?? []).some(
          (r) => r.verdict === "correct" && r.replaced_by_claim_id === id
        )
    )
    if (!before) break
    route = before
  }
  return route?.asserted_by_kind === "person"
    ? (route.asserted_by_name ?? null)
    : null
}

/** Store's relation between two sections, as each end reads it. */
const SECTION_RELATIONS: Record<
  string,
  { from: SectionLink["relation"]; to: SectionLink["relation"] }
> = {
  same_as: { from: "same_as", to: "same_as" },
  overlaps: { from: "overlaps", to: "overlaps" },
  // A section split into pieces: the one cut is the link's from.
  split_into: { from: "cut_into", to: "cut_from" },
}

function goneOf(
  feature: StoreFeature,
  otherId: string
): { year: number | null } | null {
  const ended = feature.inherited_claims.filter(
    (c) =>
      c.inherited_from === otherId &&
      c.attribute_key === "status" &&
      c.status === "accepted" &&
      c.value_text === "decommissioned"
  )
  if (ended.length === 0) return null
  const years = ended
    .flatMap((c) => c.citations.filter((x) => x.role === "map_omits"))
    .flatMap((x) => sheetYear(x) ?? [])
  return { year: years.length > 0 ? Math.min(...years) : null }
}

/**
 * A section's links to other sections, confirmed or proposed, read only,
 * and the lines traced as gone a person confirmed end it. A proposed link
 * to a line traced as gone is not here: it is a proposed end or cut.
 */
function sectionLinksOf(
  feature: StoreFeature,
  isSection: (id: string) => boolean
): SectionLink[] {
  return feature.links.flatMap((link) => {
    const words = SECTION_RELATIONS[link.relation]
    const status = link.status
    if (!words || (status !== "confirmed" && status !== "proposed")) return []
    const from = link.from_feature_id === feature.id
    const other = from ? link.to_feature_id : link.from_feature_id
    if (other === feature.id) return []
    const relation = from ? words.from : words.to
    if (isSection(other))
      return [{ id: link.id, relation, otherSectionId: other, status }]
    if (status !== "confirmed" || END_RELATIONS[link.relation] === undefined)
      return []
    const gone = goneOf(feature, other)
    if (!gone) return []
    const goneYear = gone.year
    return [
      {
        id: link.id,
        relation,
        otherSectionId: other,
        status,
        gone: true,
        ...(goneYear === null ? {} : { goneYear }),
      },
    ]
  })
}

/**
 * One claim as the fact window shows it: its value, its period, who found it
 * and who accepted it, or who set it, the values it replaced, and every
 * citation. A person's claim accepted with no review of its own was set by
 * them directly (a typed edit, a correction).
 */
function entryOf(
  claim: StoreClaim,
  value: string,
  state: ClaimEntry["state"],
  inScope: readonly StoreClaim[]
): ClaimEntry {
  const reviews = claim.reviews ?? []
  const accept = reviews.find((r) => r.verdict === "accept")
  const person = claim.asserted_by_kind === "person"
  const name = claim.asserted_by_name || undefined
  const corrected = inScope.filter((other) =>
    (other.reviews ?? []).some(
      (r) =>
        r.verdict === "correct" &&
        claim.id != null &&
        r.replaced_by_claim_id === claim.id
    )
  )
  const replaced = corrected.flatMap((c) => valueOf(statedFromClaim(c)) ?? [])
  const line = corrected.find((c) => lineWords(c) !== null)?.value_geom
  return {
    ...(claim.id ? { id: claim.id } : {}),
    value,
    state,
    ...(claim.valid_edtf ? { valid: claim.valid_edtf } : {}),
    ...(claim.created_at ? { madeAt: localDay(claim.created_at) } : {}),
    ...(name && (!person || state === "proposed" || accept)
      ? { foundBy: name }
      : {}),
    ...(name && person && state === "accepted" && !accept
      ? { setBy: name }
      : {}),
    ...(accept?.reviewer_name ? { acceptedBy: accept.reviewer_name } : {}),
    ...(accept?.created_at ? { acceptedAt: accept.created_at } : {}),
    replaced,
    ...(line ? { replacedLine: lineGeometry(line, claim.id ?? "") } : {}),
    ...(claim.inherited_from ? { inheritedFrom: claim.inherited_from } : {}),
    citations: claim.citations.map((x) => toCitation(x, claim.inherited_from)),
  }
}

/** The lines traced as gone that a section's proposed ends point at. */
export function removalIdsOf(
  sections: readonly Pick<Section, "proposedEnds">[]
) {
  return [
    ...new Set(
      sections.flatMap((s) => s.proposedEnds.map((e) => e.otherSectionId))
    ),
  ]
}

function parsed(input: InputNetwork): Network {
  try {
    return parseNetwork(input)
  } catch (error) {
    throw new StoreError(
      "unreadable",
      error instanceof Error && "detail" in error
        ? String(error.detail)
        : String(error)
    )
  }
}
