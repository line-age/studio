import { GAS_WORDS, wordsOf, type NetworkWords } from "./network-words"
import { buildSpanOf } from "./facts"
import { withClaims, withDerivedRows } from "./schema"
import type {
  Claim,
  Edition,
  Geometry,
  Network,
  Pipeline,
  Position,
  Section,
} from "./schema"
import {
  DEFAULT_REQUIRED,
  groupStatus,
  claimWaiting,
  needsDecision,
  NOT_EDITABLE_ON_SECTION,
  sectionStatus,
  statusCounts,
  unknownByAttribute,
  type SectionStatus,
  type StatusCounts,
  type StatusRule,
} from "./status"

/*
 * Everything the screen shows that is not stored: counts, status, what is in
 * view, what a search matches. Pure functions, so they are easy to test and
 * the same answers will hold when the data comes from an API.
 */

/** [west, south, east, north] in degrees. */
export type Bounds = [number, number, number, number]

const UNASSIGNED_ID = "unassigned"

export interface Stats {
  /** Claims in total. */
  total: number
  /** Claims with a value and at least one citation. */
  cited: number
  /** Claims whose value is Unknown. */
  unknown: number
  /** AI proposals waiting. */
  proposals: number
}

/** What a section goes by in words: its name, or its code when it has none. */
export function sectionLabel(section: Section): string {
  return section.name ?? section.code
}

/** A section's claims that carry at least one citation, in claim order. */
export function citedClaims(claims: readonly Claim[]): Claim[] {
  return claims.filter((claim) => claim.citations.length > 0)
}

/** What a pipeline goes by in words: its name, or its code when it has none. */
export function pipelineLabel(pipeline: Pipeline): string {
  return pipeline.name ?? pipeline.code
}

/**
 * The attributes Edit can touch: every one of the given sections' own claims
 * (never Name, Owner or Operator, which are the pipeline's), in the order
 * they first appear. The same list the properties panel lists as claim rows.
 */
export function editableAttributes(sections: readonly Section[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const section of sections) {
    for (const claim of section.values) {
      if (NOT_EDITABLE_ON_SECTION.includes(claim.attribute)) continue
      if (!seen.has(claim.attribute)) {
        seen.add(claim.attribute)
        out.push(claim.attribute)
      }
    }
  }
  return out
}

/**
 * A Build date typed in Edit as the claim it is saved as (R8): status
 * "operational" from the year typed, so its row then reads "In service by
 * <year>". Any other edit is itself.
 */
function asStatusEdit(edit: SectionEdit): SectionEdit & { valid?: string } {
  if (edit.attribute !== BUILD_DATE_ATTRIBUTE) return edit
  const year = edit.value?.match(/\d{4}/)?.[0]
  return year
    ? { attribute: "Status", value: "operational", valid: year }
    : { attribute: "Status", value: null }
}

/** One field Edit writes: a section's claim, set to a new value or to Unknown. */
export interface SectionEdit {
  attribute: string
  /** null clears the claim to Unknown. */
  value: string | null
}

/**
 * A person's edit, applied to the sections it names: each attribute's claim
 * becomes a fresh one, with the new value and, unless it is cleared to
 * Unknown, one citation (the invariant in schema.ts needs at least one). A
 * person's edit always overrides what was there, so the old claim is simply
 * replaced, not kept alongside it.
 */
export function applySectionEdits(
  network: Network,
  sectionIds: readonly string[],
  edits: readonly SectionEdit[],
  note: string
): Network {
  const targets = new Set(sectionIds)
  const madeAt = new Date().toISOString().slice(0, 10)
  const nextClaims = (claims: Claim[]): Claim[] => {
    for (const typed of edits) {
      // Build date has no claim of its own: a year is "in operation" from it.
      const edit = asStatusEdit(typed)
      const value = edit.value
      const citations =
        value === null
          ? []
          : [
              {
                source: "Studio edit",
                ...(note.trim() ? { quote: note.trim() } : {}),
              },
            ]
      const at = claims.findIndex((c) => c.attribute === edit.attribute)
      const old = at === -1 ? null : claims[at]
      // One section's value replaced by a person: the old one stays known.
      const replaced =
        targets.size === 1 &&
        typed.attribute !== BUILD_DATE_ATTRIBUTE &&
        value !== null &&
        old?.value &&
        old.value !== value &&
        !old.fromPipeline
          ? [...(old.replaced ?? []), old.value]
          : []
      const claim: Claim = {
        attribute: edit.attribute,
        value,
        ...(edit.valid ? { valid: edit.valid } : {}),
        citations,
        proposals: [],
        madeAt,
        ...(replaced.length > 0 ? { replaced } : {}),
      }
      claims =
        at === -1
          ? [...claims, claim]
          : claims.map((c, i) => (i === at ? claim : c))
    }
    return claims
  }
  return {
    ...network,
    sections: network.sections.map((section) =>
      // Only the sample's sections hold their claims; on store's data an
      // edit is written to store and the network read again instead.
      targets.has(section.id) && section.claims
        ? withDerivedRows(
            withClaims(section, nextClaims(section.claims)),
            network.pipelines,
            wordsOf(network)
          )
        : section
    ),
  }
}

/**
 * What the switch above the list shows: every section, only the sections in
 * a pipeline, or only the ones in none. It sets the rows of the list, the
 * lines on the map and the filters offered, in one move.
 */
export const SCOPES = ["all", "pipelines", "unplaced"] as const
export type Scope = (typeof SCOPES)[number]

/** Whether a value read from outside (a link, a control) is a scope. */
export const isScope = (value: unknown): value is Scope =>
  SCOPES.some((scope) => scope === value)

/** Each scope in words: on the switch, as the panel's title, as the column. */

/**
 * What a section in no pipeline is attached to the Agent chat under: it has
 * no pipeline to name, and no row of the list has this id.
 */
export const NO_PIPELINE_ID = "unassigned:none"

/** A section is placed once a person confirmed it part of a pipeline. */
export const isPlaced = (section: Section): boolean =>
  section.pipelineId !== null

/**
 * Whether the switch shows a section. One only proposed for a pipeline is
 * still unplaced: a proposal changes nothing.
 */
export function inScope(section: Section, scope: Scope): boolean {
  return scope === "all" || (scope === "pipelines") === isPlaced(section)
}

/**
 * The claims about a pipeline, in the order the screen lists them: name,
 * owner, operator. An attribute nobody has a claim for is one Unknown row; an
 * attribute that changed over the pipeline's life has one row per period.
 */
const PIPELINE_ATTRIBUTES = ["Name", "Owner", "Operator"] as const

export function pipelineClaims(pipeline: Pipeline): Claim[] {
  return PIPELINE_ATTRIBUTES.flatMap((attribute) => {
    const claims = pipeline.claims.filter((c) => c.attribute === attribute)
    return claims.length > 0
      ? claims
      : [{ attribute, value: null, citations: [], proposals: [] }]
  })
}

/** For each section in a pipeline, the owners its pipeline is cited as having. */
export function ownersBySection(
  network: Network
): ReadonlyMap<string, readonly string[]> {
  const owners = new Map(
    network.pipelines.map((p) => [
      p.id,
      [
        ...new Set(
          p.claims.flatMap((c) =>
            c.attribute === COMPANY_ATTRIBUTE && c.value !== null
              ? [c.value]
              : []
          )
        ),
      ],
    ])
  )
  const out = new Map<string, readonly string[]>()
  for (const section of network.sections) {
    const found = section.pipelineId ? owners.get(section.pipelineId) : null
    if (found && found.length > 0) out.set(section.id, found)
  }
  return out
}

/**
 * One row of the list. Grouped by pipeline: a pipeline with the sections
 * confirmed part of it, a proposed pipeline (no section is confirmed yet)
 * with the sections proposed for it, or the one group of sections in no
 * pipeline. Grouped by edition: the sections first seen in one edition, in a
 * pipeline or not.
 */
/**
 * A section as store's list gives it: everything but its claims, which are its
 * detail (read when it is opened) and absent on store's data. Counts, filters
 * and the list read this, so none of them can read `claims` (frontend/AGENTS.md:
 * "Never `claims` for a count or a filter").
 */
export type ListedSection = Omit<Section, "claims">

export interface PipelineSummary {
  id: string
  /** null for a group of sections by first seen. */
  code: string | null
  name: string
  /** What the row goes by in the list: shorter than `name` for an edition. */
  label: string
  kind: "pipeline" | "proposed" | "first-seen"
  /** The pipeline behind the row; null for a group by first seen. */
  pipeline: Pipeline | null
  /** For a proposed pipeline: the lowest and highest score of its sections. */
  scores: [number, number] | null
  /** The row is a group of sections (an edition, no pipeline), not a pipeline. */
  unassigned: boolean
  /** For sections in no pipeline: the edition that first shows them. */
  firstSeen: Edition | null
  sections: ListedSection[]
  stats: Stats
  /** One word for the group; "done" only when every section is done. */
  status: SectionStatus
  /** How many sections have each status. */
  statusCounts: StatusCounts
  /** How many sections are done. */
  done: number
  /** A proposal is waiting on one of the sections. */
  needsDecision: boolean
  /** For each required attribute, how many sections have it Unknown. */
  unknownByAttribute: Record<string, number>
  changed: boolean
  bounds: Bounds | null
}

/** The selected sections of one pipeline. */
export interface SelectionGroup {
  summary: PipelineSummary
  /** The selected ones, in the pipeline's order. */
  sections: Section[]
  /** Every section of the pipeline is selected. */
  whole: boolean
}

/** A selection of sections, sorted into the pipelines they belong to. */
export function groupSelection(
  summaries: PipelineSummary[],
  selection: ReadonlySet<string>
): SelectionGroup[] {
  if (selection.size === 0) return []
  const groups: SelectionGroup[] = []
  for (const summary of summaries) {
    const sections = summary.sections.filter((s) => selection.has(s.id))
    if (sections.length > 0) {
      groups.push({
        summary,
        sections,
        whole: sections.length === summary.sections.length,
      })
    }
  }
  return groups
}

/** "14 sections in 3 pipelines": the size of a selection in words. */
export function selectionSize(
  groups: SelectionGroup[],
  w: NetworkWords = GAS_WORDS
): string {
  const sections = groups.reduce((n, g) => n + g.sections.length, 0)
  const pipelines = groups.filter((g) => !g.summary.unassigned).length
  const words = plural(sections, "section")
  if (pipelines === 0) return words
  if (pipelines < groups.length) return `${words}, some in no ${w.line}`
  return `${words} in ${plural(pipelines, w.line)}`
}

/*
 * Progress, said one way everywhere, always with what it counts. A pipeline
 * counts its sections done; a section counts its required claims cited, the
 * same claims its status is worked out from (the fixed rule). Sections
 * in no pipeline cannot be done, so a group of them says how many it has: a
 * bare number in a row, under the "Not in a pipeline" heading that says what
 * it counts (edition names leave no room for a noun), "312 sections" in full.
 */

/** The progress of a row of the list: a pipeline, or a group in none. */
export function summaryProgress(
  summary: PipelineSummary,
  form: "short" | "long" = "short"
): string {
  // A proposed pipeline: the best score of its sections in a row, all of
  // them in full.
  if (summary.kind === "proposed" && summary.scores) {
    const [low, high] = summary.scores
    // A row has the "Proposed" badge beside it: the bare number is enough.
    if (form === "short") return high.toFixed(2)
    return low === high
      ? `Score ${high.toFixed(2)}`
      : `Scores ${low.toFixed(2)} to ${high.toFixed(2)}`
  }
  // A pipeline says how far its work has come; a group in none, its size.
  if (!summary.unassigned) {
    const { done } = summary
    const total = summary.sections.length
    return form === "short"
      ? `${formatCount(done)}/${formatCount(total)} done`
      : `${formatCount(done)} of ${plural(total, "section")} done`
  }
  return form === "short"
    ? formatCount(summary.sections.length)
    : plural(summary.sections.length, "section")
}

/** "3 pipelines", or "3 groups" when some of them are not pipelines. */
export function groupsLabel(
  groups: { unassigned: boolean }[],
  w: NetworkWords = GAS_WORDS
): string {
  return groups.some((g) => g.unassigned)
    ? plural(groups.length, "group")
    : plural(groups.length, w.line)
}

export function sectionStats(section: ListedSection): Stats {
  let cited = 0
  let proposals = 0
  for (const claim of section.values) {
    if (claim.value !== null) cited += 1
    proposals += claim.proposals
  }
  proposals += section.proposedEnds.length
  const total = section.values.length
  return { total, cited, unknown: total - cited, proposals }
}

function sumStats(sections: ListedSection[]): Stats {
  const sum: Stats = { total: 0, cited: 0, unknown: 0, proposals: 0 }
  for (const section of sections) {
    const s = sectionStats(section)
    sum.total += s.total
    sum.cited += s.cited
    sum.unknown += s.unknown
    sum.proposals += s.proposals
  }
  return sum
}

function lines(geometry: Geometry): Position[][] {
  return geometry.type === "LineString"
    ? [geometry.coordinates]
    : geometry.coordinates
}

export function geometryBounds(geometry: Geometry): Bounds {
  let west = Infinity
  let south = Infinity
  let east = -Infinity
  let north = -Infinity
  for (const line of lines(geometry)) {
    for (const [lon, lat] of line) {
      if (lon < west) west = lon
      if (lon > east) east = lon
      if (lat < south) south = lat
      if (lat > north) north = lat
    }
  }
  return [west, south, east, north]
}

export function unionBounds(all: Bounds[]): Bounds | null {
  if (all.length === 0) return null
  const out: Bounds = [...all[0]]
  for (const b of all) {
    if (b[0] < out[0]) out[0] = b[0]
    if (b[1] < out[1]) out[1] = b[1]
    if (b[2] > out[2]) out[2] = b[2]
    if (b[3] > out[3]) out[3] = b[3]
  }
  return out
}

export function intersects(a: Bounds, b: Bounds): boolean {
  return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1]
}

/** The earliest edition that shows the section: where it is first seen. */
export function firstEdition(
  network: Network,
  section: Section
): Edition | null {
  let first: Edition | null = null
  for (const edition of network.editions) {
    if (!section.editionIds.includes(edition.id)) continue
    if (first === null || edition.year < first.year) first = edition
  }
  return first
}

/**
 * A group with only some of its sections: what the filters, or the map view,
 * leave of it. Everything counted from the sections is counted again. Only
 * for a group; a pipeline is a thing of its own and stays whole.
 */
function withSections(
  summary: PipelineSummary,
  sections: Section[],
  rule: StatusRule
): PipelineSummary {
  const counts = statusCounts(sections, rule)
  return {
    ...summary,
    sections,
    stats: sumStats(sections),
    status: groupStatus(counts),
    statusCounts: counts,
    done: counts.done,
    needsDecision: sections.some(needsDecision),
    unknownByAttribute: unknownByAttribute(sections, rule),
    changed: sections.some((s) => s.changedSinceReview),
    bounds: unionBounds(sections.map((s) => geometryBounds(s.geometry))),
  }
}

/**
 * The rows the filters leave. A pipeline stays whole when one of its
 * sections passes. A group (an edition, no pipeline) keeps only the sections
 * that pass, and with a `view` only those in it: a group spans the map, so
 * its row is what one can see and select of it.
 */
export function narrowRows(
  summaries: PipelineSummary[],
  criteria: SectionCriteria,
  view: Bounds | null = null
): PipelineSummary[] {
  const filtering = hasCriteria(criteria)
  return summaries.flatMap((summary) => {
    if (!summary.unassigned) {
      return matchesCriteria(summary, criteria) && inView(summary, view)
        ? [summary]
        : []
    }
    if (!filtering && view === null) return [summary]
    const sections = summary.sections.filter(
      (section) =>
        (!filtering || sectionMatches(section, criteria)) &&
        (view === null || intersects(geometryBounds(section.geometry), view))
    )
    if (sections.length === 0) return []
    return sections.length === summary.sections.length
      ? [summary]
      : [withSections(summary, sections, criteria.rule)]
  })
}

/** The id of the group of sections in no pipeline, first seen in an edition. */
export function firstSeenGroupId(editionId: string): string {
  return `${UNASSIGNED_ID}:${editionId}`
}

/** One row of the list, with everything counted from its sections. */
function buildRow(
  rule: StatusRule,
  id: string,
  code: string | null,
  name: string,
  sections: Section[],
  firstSeen: Edition | null = null,
  pipeline: Pipeline | null = null,
  scores: [number, number] | null = null
): PipelineSummary {
  const counts = statusCounts(sections, rule)
  return {
    id,
    code,
    name,
    label: firstSeen ? firstSeen.label : name,
    kind: firstSeen ? "first-seen" : scores ? "proposed" : "pipeline",
    pipeline,
    scores,
    unassigned: firstSeen !== null,
    firstSeen,
    sections,
    stats: sumStats(sections),
    status: groupStatus(counts),
    statusCounts: counts,
    done: counts.done,
    needsDecision: sections.some(needsDecision),
    unknownByAttribute: unknownByAttribute(sections, rule),
    changed: sections.some((s) => s.changedSinceReview),
    bounds: unionBounds(sections.map((s) => geometryBounds(s.geometry))),
  }
}

/**
 * One group per edition, with the sections it is the first to show, oldest
 * first. Of the whole network, or of the sections given.
 */
export function editionRows(
  network: Network,
  rule: StatusRule = DEFAULT_REQUIRED,
  sections: readonly Section[] = network.sections
): PipelineSummary[] {
  const byEdition = new Map<string, Section[]>()
  for (const section of sections) {
    const first = firstEdition(network, section)
    if (!first) continue
    const held = byEdition.get(first.id)
    if (held) held.push(section)
    else byEdition.set(first.id, [section])
  }
  return [...network.editions]
    .sort((a, b) => a.year - b.year)
    .flatMap((edition) => {
      const held = byEdition.get(edition.id)
      return held
        ? [
            buildRow(
              rule,
              firstSeenGroupId(edition.id),
              null,
              `First seen in the ${edition.label}`,
              held,
              edition
            ),
          ]
        : []
    })
}

/**
 * The rows of the list for what the switch shows. There is no edition in
 * force.
 *
 * Pipelines: one row per pipeline that has a confirmed section, in file
 * order, then the proposed pipelines: those with no confirmed section at
 * all, each with the sections proposed for it.
 *
 * Unplaced: one group per edition, with the sections in no pipeline that it
 * is the first to show, oldest first. A section only proposed for a pipeline
 * is among them.
 *
 * All: the pipelines, the proposed ones, then the unplaced groups.
 */
export function summarise(
  network: Network,
  rule: StatusRule = DEFAULT_REQUIRED,
  scope: Scope = "all"
): PipelineSummary[] {
  const out: PipelineSummary[] = []
  if (scope !== "unplaced") {
    const byPipeline = new Map<string, Section[]>()
    const byProposal = new Map<string, Section[]>()
    const scoresOf = new Map<string, number[]>()
    const push = (map: Map<string, Section[]>, key: string, s: Section) => {
      const list = map.get(key)
      if (list) list.push(s)
      else map.set(key, [s])
    }
    for (const section of network.sections) {
      if (section.pipelineId !== null) {
        push(byPipeline, section.pipelineId, section)
      }
      for (const proposed of section.proposedMemberships) {
        push(byProposal, proposed.pipelineId, section)
        scoresOf.set(proposed.pipelineId, [
          ...(scoresOf.get(proposed.pipelineId) ?? []),
          proposed.score,
        ])
      }
    }
    for (const pipeline of network.pipelines) {
      const sections = byPipeline.get(pipeline.id)
      if (sections) {
        out.push(
          buildRow(
            rule,
            pipeline.id,
            pipeline.code,
            pipelineLabel(pipeline),
            sections,
            null,
            pipeline
          )
        )
      }
    }
    // A pipeline is proposed while no section anywhere is confirmed part of it.
    for (const pipeline of network.pipelines) {
      const sections = byProposal.get(pipeline.id)
      const scores = scoresOf.get(pipeline.id)
      if (byPipeline.has(pipeline.id) || !sections || !scores) continue
      out.push(
        buildRow(
          rule,
          pipeline.id,
          pipeline.code,
          pipelineLabel(pipeline),
          sections,
          null,
          pipeline,
          [Math.min(...scores), Math.max(...scores)]
        )
      )
    }
  }
  if (scope !== "pipelines") {
    out.push(
      ...editionRows(
        network,
        rule,
        network.sections.filter((section) => !isPlaced(section))
      )
    )
  }
  return out
}

/** The attribute that holds the company, and the one that holds the build year. */
export const COMPANY_ATTRIBUTE = "Owner"
export const BUILD_DATE_ATTRIBUTE = "Build date"

/** How a proposed end takes a section: the whole of it, or a part (a cut). */
export const PROPOSED_ENDS = ["end", "cut"] as const
export type ProposedEndKind = (typeof PROPOSED_ENDS)[number]
export const PROPOSED_END_LABEL: Record<ProposedEndKind, string> = {
  end: "The whole section",
  cut: "Part of it",
}

/** The id of the person who traced a section, as its only value; none when not said. */
export function tracerOf(section: ListedSection): readonly string[] {
  return section.tracedBy ? [section.tracedBy.id] : []
}

/** Every tracer the sections name, by id: the name the screen shows. */
export function tracerNames(
  sections: readonly Section[]
): ReadonlyMap<string, string> {
  const names = new Map<string, string>()
  for (const section of sections) {
    if (section.tracedBy) names.set(section.tracedBy.id, section.tracedBy.name)
  }
  return names
}

/** Whether a value read from outside is a kind of proposed end. */
export const isProposedEndKind = (value: unknown): value is ProposedEndKind =>
  PROPOSED_ENDS.some((kind) => kind === value)

/** The kinds of proposed end waiting on a section, each once. */
export function proposedEndKinds(section: ListedSection): ProposedEndKind[] {
  return PROPOSED_ENDS.filter((kind) =>
    section.proposedEnds.some((end) => end.kind === kind)
  )
}

/** What a section has to satisfy to pass the filters. Empty parts ask nothing. */
export interface SectionCriteria {
  /** One of these attributes is Unknown on the section. */
  unknownIn: readonly string[]
  /** The section's company is one of these. */
  companies: readonly string[]
  /** The section's build year is in this range, ends included. */
  builtFrom: number | null
  builtTo: number | null
  /** The section's record was added in this range of ISO days, ends included. */
  addedFrom: string | null
  addedTo: string | null
  /** The section has this status. */
  status: SectionStatus | "all"
  /** A proposal is waiting on the section. */
  needsDecision: boolean
  /** One of these editions (by id) is the first to show the section. */
  firstSeenEditions: readonly string[]
  /** The section's length in km is in this range, ends included. */
  lengthFrom: number | null
  lengthTo: number | null
  /** A proposed end of one of these kinds waits on the section. */
  proposedEnd: readonly ProposedEndKind[]
  /** One of these people (by store's id) traced the section. */
  tracers: readonly string[]
  /** The section changed since a person last reviewed it. */
  changedOnly: boolean
  /** The section's cited diameter is one of these. */
  diameters: readonly string[]
  /** The section runs through one of these states. */
  states: readonly string[]
  /** Rows built one by one, beside today's filters. */
  rows: readonly FilterRow[]
  /** The status rule: the attributes that must be cited. */
  rule: StatusRule
  /** The network's words: which fact its size filter reads. Natural gas's when not given. */
  words?: NetworkWords
  /**
   * The owners of each section's pipeline (`ownersBySection`). Owner is a
   * claim on the pipeline; without this no section has a company.
   */
  owners?: ReadonlyMap<string, readonly string[]>
  /** The year of each edition, by id, for First shown by. */
  editionYears?: ReadonlyMap<string, number>
  /** The states each section runs through (`statesBySection`). */
  statesOf?: { get(sectionId: string): readonly string[] | undefined }
}

export const NO_CRITERIA: SectionCriteria = {
  unknownIn: [],
  companies: [],
  builtFrom: null,
  builtTo: null,
  addedFrom: null,
  addedTo: null,
  status: "all",
  needsDecision: false,
  firstSeenEditions: [],
  lengthFrom: null,
  lengthTo: null,
  proposedEnd: [],
  tracers: [],
  changedOnly: false,
  diameters: [],
  states: [],
  rows: [],
  rule: DEFAULT_REQUIRED,
}

const valueOf = (section: Section, attribute: string) =>
  section.values.find((claim) => claim.attribute === attribute)?.value ?? null

/**
 * The companies a section is cited as owned by: its pipeline's owners over
 * its life, and its own Owner claim where a source gives one. None when both
 * are Unknown.
 */
export function companiesOf(
  section: ListedSection,
  owners: SectionCriteria["owners"]
): readonly string[] {
  const row = section.values.find((v) => v.attribute === COMPANY_ATTRIBUTE)
  // A row read from the pipeline is the pipeline's owners, counted already.
  const own = row && !row.fromPipeline ? row.value : null
  const ofPipeline = owners?.get(section.id) ?? []
  return own === null || ofPipeline.includes(own)
    ? ofPipeline
    : [...ofPipeline, own]
}

/** The id of the first edition that shows the section; null when none is known. */
export function firstSeenEditionId(
  section: ListedSection,
  editionYears: SectionCriteria["editionYears"]
): string | null {
  // In the order the network lists its editions, as `firstEdition` does, so
  // two editions of one year never put a section under different ones in
  // the list and in the filter.
  let first: string | null = null
  let year = Infinity
  for (const [id, y] of editionYears ?? []) {
    if (y < year && section.editionIds.includes(id)) {
      year = y
      first = id
    }
  }
  return first
}

const EARTH_KM = 6371.0088
const RADIANS = Math.PI / 180

/** Great-circle distance between two points, longitude first, in km. */
function haversineKm(a: readonly number[], b: readonly number[]): number {
  const dLat = (b[1] - a[1]) * RADIANS
  const dLng = (b[0] - a[0]) * RADIANS
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a[1] * RADIANS) *
      Math.cos(b[1] * RADIANS) *
      Math.sin(dLng / 2) ** 2
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** How long a path of points is along the ground, longitude first, in km. */
export function pathKm(points: readonly (readonly number[])[]): number {
  let km = 0
  for (let i = 1; i < points.length; i += 1) {
    km += haversineKm(points[i - 1], points[i])
  }
  return km
}

const lengths = new WeakMap<Section["geometry"], number>()

/**
 * How long a section's line is, in km, summed over its parts. Worked out
 * from the route as traced, once per geometry. Where a line lies is not a
 * claim, so neither is its length.
 */
export function lengthKm(section: Pick<Section, "geometry">): number {
  const known = lengths.get(section.geometry)
  if (known !== undefined) return known
  let km = 0
  for (const part of lines(section.geometry)) km += pathKm(part)
  lengths.set(section.geometry, km)
  return km
}

/** A section's build date as its row reads; null when Unknown. */
function buildDateOf(section: ListedSection): string | null {
  return valueOf(section, BUILD_DATE_ATTRIBUTE)
}

/** The latest year a section's build date covers; null when Unknown. */
export function buildYear(section: ListedSection): number | null {
  return buildSpanOf(buildDateOf(section))?.to ?? null
}

export function hasCriteria(criteria: SectionCriteria): boolean {
  return (
    criteria.unknownIn.length > 0 ||
    criteria.companies.length > 0 ||
    criteria.builtFrom !== null ||
    criteria.builtTo !== null ||
    criteria.addedFrom !== null ||
    criteria.addedTo !== null ||
    criteria.status !== "all" ||
    criteria.needsDecision ||
    criteria.firstSeenEditions.length > 0 ||
    criteria.lengthFrom !== null ||
    criteria.lengthTo !== null ||
    criteria.proposedEnd.length > 0 ||
    criteria.tracers.length > 0 ||
    criteria.changedOnly ||
    criteria.diameters.length > 0 ||
    criteria.states.length > 0 ||
    criteria.rows.some((r) => rowState(r) === "whole")
  )
}

/**
 * One condition on a section: a fact (the catalogue's key, or a claim row's
 * name for Unknown), how it is compared, and what with. Every row must
 * hold, except the rows `inAnyGroup`, of which any one is enough. `from`
 * says who made it: a person, or the Agent.
 */
export interface FilterRow {
  fact: string
  comparison: Comparison
  values: readonly string[]
  low: number | string | null
  high: number | string | null
  inAnyGroup: boolean
  from: "person" | "agent"
  /**
   * A section whose value of the fact is Unknown passes too. Without it an
   * Unknown value matches nothing: a filter never guesses (Figma `121:246`).
   */
  keepsUnknown?: boolean
}

export const COMPARISONS = [
  "is",
  "is-not",
  "any-of",
  "contains",
  "between",
  "at-least",
  "at-most",
  "unknown",
  "cited",
  "proposal-waiting",
] as const
export type Comparison = (typeof COMPARISONS)[number]

/**
 * Whether a row can apply: whole, and able to be true. One that is not is
 * kept on the screen with why, and asks nothing of a section.
 */
export function rowState(
  r: FilterRow
): "whole" | "needs-value" | "cannot-be-true" {
  switch (r.comparison) {
    case "unknown":
    case "cited":
    case "proposal-waiting":
      return "whole"
    case "contains":
      return r.values.some((v) => v.trim() !== "") ? "whole" : "needs-value"
    case "is":
    case "is-not":
    case "any-of":
      return r.values.length > 0 ? "whole" : "needs-value"
    case "at-least":
      return r.low === null ? "needs-value" : "whole"
    case "at-most":
      return r.high === null ? "needs-value" : "whole"
    case "between":
      if (r.low === null || r.high === null) return "needs-value"
      return r.low > r.high ? "cannot-be-true" : "whole"
  }
}

const row = (
  fact: string,
  comparison: Comparison,
  values: readonly string[] = [],
  low: number | string | null = null,
  high: number | string | null = null,
  inAnyGroup = false
): FilterRow => ({
  fact,
  comparison,
  values,
  low,
  high,
  inAnyGroup,
  from: "person",
})

/**
 * The rows a set of criteria asks for: today's filters as rows, then the
 * rows built one by one. A row that cannot apply is left out.
 */
export function rowsOf(criteria: SectionCriteria): FilterRow[] {
  const rows: FilterRow[] = []
  const anyOf = (fact: string, values: readonly string[]) => {
    if (values.length > 0) rows.push(row(fact, "any-of", values))
  }
  // One end of a range is "at least" or "at most"; both are "between".
  const range = (
    fact: string,
    low: number | string | null,
    high: number | string | null
  ) => {
    if (low !== null || high !== null)
      rows.push(row(fact, "between", [], low, high))
  }
  if (criteria.status !== "all")
    rows.push(row("section_status", "is", [criteria.status]))
  if (criteria.needsDecision) rows.push(row("*", "proposal-waiting"))
  for (const attribute of criteria.unknownIn)
    rows.push(row(attribute, "unknown", [], null, null, true))
  anyOf("owner", criteria.companies)
  range("build_date", criteria.builtFrom, criteria.builtTo)
  range("added", criteria.addedFrom, criteria.addedTo)
  anyOf("first_seen", criteria.firstSeenEditions)
  range("length", criteria.lengthFrom, criteria.lengthTo)
  anyOf("proposed_end", criteria.proposedEnd)
  anyOf("traced_by", criteria.tracers)
  if (criteria.changedOnly)
    rows.push(row("changed_since_review", "is", ["yes"]))
  // The network's size fact (Diameter, Voltage), read through its words.
  anyOf("size", criteria.diameters)
  anyOf("state", criteria.states)
  return [...rows, ...criteria.rows.filter((r) => rowState(r) === "whole")]
}

/** A claim row's name as the catalogue keys it: "Build date" is build_date. */
const keyOfRow = (attribute: string) =>
  attribute.toLocaleLowerCase().replaceAll(" ", "_")

/** The claim row a fact names, by the row's name or the catalogue's key. */
function claimRowOf(
  section: ListedSection,
  fact: string,
  criteria: SectionCriteria
) {
  const size = (criteria.words ?? GAS_WORDS).size
  const wanted = fact === "size" ? size?.attribute : fact
  return section.values.find(
    (v) =>
      v.attribute === wanted ||
      keyOfRow(v.attribute) === wanted ||
      (size !== null && fact === size.key && v.attribute === size.attribute)
  )
}

/**
 * What a section holds of a fact, as words to match and a number to
 * compare. Facts Studio works out read from their own place; any other is
 * the section's claim row.
 */
export function heldOf(
  section: ListedSection,
  fact: string,
  criteria: SectionCriteria
): { texts: readonly string[]; num: number | string | null } {
  const texts = (t: readonly string[]) => ({ texts: t, num: null })
  switch (fact) {
    case "section_status":
      return texts([sectionStatus(section, criteria.rule)])
    case "owner":
      return texts(companiesOf(section, criteria.owners))
    case "added":
      return { texts: [], num: section.addedAt ?? null }
    case "first_seen": {
      // A section no sheet is cited for is first shown by none.
      const first = firstSeenEditionId(section, criteria.editionYears)
      return {
        texts: first === null ? [] : [first],
        num:
          first === null ? null : (criteria.editionYears?.get(first) ?? null),
      }
    }
    case "length":
      return { texts: [], num: lengthKm(section) }
    case "proposed_end":
      return texts(section.proposedEnds.map((end) => end.kind))
    case "traced_by":
      // A section nobody is named for was traced by none of them.
      return texts(tracerOf(section))
    case "changed_since_review":
      return texts(section.changedSinceReview ? ["yes"] : [])
    case "state":
      return texts(criteria.statesOf?.get(section.id) ?? [])
    case "pipeline":
      // A section in no pipeline is in none of them.
      return texts(section.pipelineId === null ? [] : [section.pipelineId])
    case "name_or_code":
      // The table's search: a section's name and its code.
      return texts(
        section.name === null ? [section.code] : [section.name, section.code]
      )
  }
  const own = claimRowOf(section, fact, criteria)
  if (fact === "size" || own?.attribute === criteria.words?.size?.attribute) {
    // An Unknown size is none of these; one of several cited is enough.
    return { texts: diameterOf(section, criteria.words), num: own?.num ?? null }
  }
  return {
    texts: own?.value ? [own.value] : [],
    num: own?.num ?? null,
  }
}

/** The facts `heldOf` reads from their own place, not a claim row. */
const WORKED_OUT = new Set([
  "section_status",
  "owner",
  "added",
  "first_seen",
  "length",
  "proposed_end",
  "traced_by",
  "changed_since_review",
  "state",
  "pipeline",
  "name_or_code",
])

/** Whether one row holds for a section; the lookups come with the criteria. */
function rowHolds(
  section: ListedSection,
  r: FilterRow,
  criteria: SectionCriteria
): boolean {
  if (
    r.keepsUnknown &&
    rowHolds(
      section,
      { ...r, comparison: "unknown", keepsUnknown: false },
      criteria
    )
  )
    return true
  switch (r.comparison) {
    case "proposal-waiting":
      // Waiting for review: a claim of the section's own waits. A proposed
      // link (pipeline, end, cut) is not decided there (plan 2026-12-18-001,
      // KTD6).
      return r.fact === "*"
        ? claimWaiting(section)
        : (claimRowOf(section, r.fact, criteria)?.proposals ?? 0) > 0
    case "unknown":
    case "cited": {
      // A worked-out fact is known when Studio can work it out; a claim
      // row when it has a value. A section with no such row has neither.
      if (WORKED_OUT.has(r.fact)) {
        const held = heldOf(section, r.fact, criteria)
        const known = held.texts.length > 0 || held.num !== null
        return r.comparison === "cited" ? known : !known
      }
      const own = claimRowOf(section, r.fact, criteria)
      if (!own) return false
      return (own.value !== null) === (r.comparison === "cited")
    }
  }
  if (r.fact === "build_date") {
    // An Unknown build date is not in any range. "In service by 1940" is
    // 1940 or earlier: in any range that reaches back to 1940.
    const span = buildSpanOf(buildDateOf(section))
    if (span === null) return false
    const low = r.comparison === "at-most" ? null : r.low
    const high = r.comparison === "at-least" ? null : r.high
    return (
      (low === null || span.to >= Number(low)) &&
      (high === null || span.from <= Number(high))
    )
  }
  const held = heldOf(section, r.fact, criteria)
  const lower = (t: string) => t.toLocaleLowerCase()
  switch (r.comparison) {
    case "is":
    case "any-of":
      return held.texts.some((t) => r.values.includes(t))
    case "is-not":
      return !held.texts.some((t) => r.values.includes(t))
    case "contains":
      return held.texts.some((t) =>
        r.values.some((v) => lower(t).includes(lower(v.trim())))
      )
    case "between":
    case "at-least":
    case "at-most": {
      // ISO days sort as text. Nothing held is in no range.
      if (held.num === null) return false
      const low = r.comparison === "at-most" ? null : r.low
      const high = r.comparison === "at-least" ? null : r.high
      return (
        (low === null || held.num >= low) && (high === null || held.num <= high)
      )
    }
  }
}

/** One section against every row of the criteria at once. */
export function sectionMatches(
  section: ListedSection,
  criteria: SectionCriteria
): boolean {
  const rows = rowsOf(criteria)
  const group = rows.filter((r) => r.inAnyGroup)
  return (
    rows.every((r) => r.inAnyGroup || rowHolds(section, r, criteria)) &&
    (group.length === 0 || group.some((r) => rowHolds(section, r, criteria)))
  )
}

/**
 * How many sections of the edition have each value, from `valuesOf`, with
 * every filter in force but `without`: what choosing a value would show.
 * Values in the order given by `order`, or by name.
 */
export function optionCounts<K extends keyof SectionCriteria>(
  summaries: PipelineSummary[],
  criteria: SectionCriteria,
  without: K,
  valuesOf: (section: Section) => readonly string[]
): { name: string; count: number }[] {
  const others = { ...criteria, [without]: NO_CRITERIA[without] }
  const counts = new Map<string, number>()
  for (const summary of summaries) {
    for (const section of summary.sections) {
      for (const name of valuesOf(section)) {
        if (!counts.has(name)) counts.set(name, 0)
      }
      if (!sectionMatches(section, others)) continue
      for (const name of new Set(valuesOf(section))) {
        counts.set(name, (counts.get(name) ?? 0) + 1)
      }
    }
  }
  return [...counts]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
}

/**
 * How many sections pass every filter but `without`: what that filter has to
 * choose among.
 */
export function passingWithout<K extends keyof SectionCriteria>(
  summaries: PipelineSummary[],
  criteria: SectionCriteria,
  without: K
): number {
  const others = { ...criteria, [without]: NO_CRITERIA[without] }
  let n = 0
  for (const summary of summaries) {
    for (const section of summary.sections) {
      if (sectionMatches(section, others)) n += 1
    }
  }
  return n
}

/**
 * Whether a filter has something to tell apart: one of its choices would
 * leave some of the `total` sections and not all of them. With every choice
 * at none or at all, the filter narrows nothing and is not offered.
 */
export function canNarrow(
  options: readonly { count: number }[],
  total: number
): boolean {
  return options.some((option) => option.count > 0 && option.count < total)
}

/**
 * Whether a range over one value of a section can narrow: two sections
 * differ, or one has the value and another has none.
 */
export function rangeNarrows(
  summaries: PipelineSummary[],
  valueOf: (section: Section) => string | number | null | undefined
): boolean {
  let first: string | number | null | undefined
  let seen = false
  for (const summary of summaries) {
    for (const section of summary.sections) {
      const value = valueOf(section) ?? null
      if (!seen) {
        first = value
        seen = true
      } else if (value !== first) return true
    }
  }
  return false
}

/**
 * The cited diameter of a section, as its only value; none when Unknown.
 * It is the row's value, what holds now: a filter finds a section under its
 * latest diameter only, never an earlier one.
 */
export function diameterOf(
  section: Section,
  w: NetworkWords = GAS_WORDS
): readonly string[] {
  const value = w.size ? valueOf(section, w.size.attribute) : null
  return value === null ? [] : [value]
}

/** A pipeline passes when one of its sections satisfies all the criteria. */
export function matchesCriteria(
  summary: PipelineSummary,
  criteria: SectionCriteria
): boolean {
  if (!hasCriteria(criteria)) return true
  return summary.sections.some((section) => sectionMatches(section, criteria))
}

/**
 * True when the pipeline has a section whose value for one of these
 * attributes is Unknown. No attributes means no narrowing.
 */
export function matchesUnknownIn(
  summary: PipelineSummary,
  attributes: readonly string[]
): boolean {
  return matchesCriteria(summary, { ...NO_CRITERIA, unknownIn: attributes })
}

/** The attributes a section has Unknown, each once: what "Unknown in" counts. */
export function unknownAttributesOf(section: ListedSection): readonly string[] {
  return [
    ...new Set(
      section.values.flatMap((c) => (c.value === null ? c.attribute : []))
    ),
  ]
}

/**
 * For each attribute, how many sections have it Unknown. Sections, as every
 * number on the screen is, not the rows that hold them.
 */
export function unknownCounts(
  summaries: PipelineSummary[]
): Map<string, number> {
  const counts = new Map<string, number>()
  for (const name of attributeNames(summaries)) counts.set(name, 0)
  for (const summary of summaries) {
    for (const section of summary.sections) {
      const unknown = new Set(
        section.values.flatMap((c) => (c.value === null ? c.attribute : []))
      )
      for (const name of unknown) counts.set(name, (counts.get(name) ?? 0) + 1)
    }
  }
  return counts
}

/**
 * Each company of the edition with how many sections are in a pipeline cited
 * as its own.
 */
export function companyCounts(
  summaries: PipelineSummary[],
  owners: SectionCriteria["owners"]
): { name: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const summary of summaries) {
    for (const section of summary.sections) {
      for (const name of companiesOf(section, owners)) {
        counts.set(name, (counts.get(name) ?? 0) + 1)
      }
    }
  }
  return [...counts]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

/** The first and last day a record of the edition was added; null when none says. */
export function addedSpan(
  summaries: PipelineSummary[]
): [string, string] | null {
  const days = summaries
    .flatMap((summary) =>
      summary.sections.flatMap((section) => section.addedAt ?? [])
    )
    .sort()
  return days.length > 0 ? [days[0], days[days.length - 1]] : null
}

/** The earliest and latest build year in the edition; null when none is cited. */
export function buildYearSpan(
  summaries: PipelineSummary[]
): [number, number] | null {
  const years = summaries.flatMap((summary) =>
    summary.sections.flatMap((section) => buildYear(section) ?? [])
  )
  return years.length > 0 ? [Math.min(...years), Math.max(...years)] : null
}

/** Every attribute of the edition, in the order sections list them. */
export function attributeNames(summaries: PipelineSummary[]): string[] {
  const names = new Set<string>()
  for (const summary of summaries) {
    for (const section of summary.sections) {
      for (const claim of section.values) names.add(claim.attribute)
    }
  }
  return [...names]
}

/** What the row of counts above the list shows, all in sections. */
interface FilterCounts {
  all: number
  status: StatusCounts
  needsDecision: number
}

/**
 * How many sections each one-click filter would leave, given the other
 * filters in force. The status counts ignore the status chosen, so each
 * says what choosing it would show; they follow "Proposals waiting" when
 * it is on. That count in turn follows the status chosen.
 */
export function filterCounts(
  summaries: PipelineSummary[],
  criteria: SectionCriteria,
  view: Bounds | null = null
): FilterCounts {
  const others = { ...criteria, status: "all" as const, needsDecision: false }
  const status: StatusCounts = {
    "not-started": 0,
    "in-progress": 0,
    sufficient: 0,
    done: 0,
  }
  let all = 0
  let waiting = 0
  for (const summary of summaries) {
    if (!inView(summary, view)) continue
    for (const section of summary.sections) {
      // A pipeline in view counts whole; a group by first seen spans the
      // map, so only its sections in view count.
      if (
        summary.unassigned &&
        view !== null &&
        !intersects(geometryBounds(section.geometry), view)
      ) {
        continue
      }
      if (!sectionMatches(section, others)) continue
      const own = sectionStatus(section, criteria.rule)
      // The filter's own test: a claim waiting (KTD6).
      const decide = claimWaiting(section)
      if (!criteria.needsDecision || decide) {
        all += 1
        status[own] += 1
      }
      if (decide && (criteria.status === "all" || criteria.status === own)) {
        waiting += 1
      }
    }
  }
  return { all, status, needsDecision: waiting }
}

export function inView(summary: PipelineSummary, view: Bounds | null): boolean {
  if (view === null || summary.bounds === null) return true
  if (!intersects(summary.bounds, view)) return false
  return summary.sections.some((s) =>
    intersects(geometryBounds(s.geometry), view)
  )
}

type SearchMatch =
  | { kind: "pipeline"; sections: number }
  | { kind: "section"; sectionId: string; name: string; code: string | null }
  | { kind: "sections"; count: number }
  | { kind: "claim"; attribute: string; value: string; sections: number }
  | { kind: "unknown"; attributes: string[]; sections: number }

/** One section a search found, and why when it was not its own name. */
interface SectionMatch {
  sectionId: string
  /** The section's name, or its code when it has none. */
  name: string
  /** The code beside the name; null when the name is the code. */
  code: string | null
  /** "Owner: Alder Gas Co." or "Owner: Unknown"; null for a name or code match. */
  reason: string | null
}

interface SearchHit {
  summary: PipelineSummary
  matches: SearchMatch[]
  /** Every section that matched, in the pipeline's order. */
  sections: SectionMatch[]
  /** The first matching section, so opening the hit can go straight to it. */
  firstSectionId: string | null
}

const fold = (text: string) => text.toLocaleLowerCase()

const named = (section: Section, needle: string) =>
  fold(section.name ?? "").includes(needle) ||
  fold(section.code).includes(needle)

/** A section's name and code as a search result shows them. */
const titleOf = (section: Section) => ({
  name: sectionLabel(section),
  code: section.name === null ? null : section.code,
})

/**
 * Search the given pipelines: by pipeline name or code, section name or code,
 * and cited value. A query with the word "unknown" finds sections with an
 * Unknown claim instead; more words narrow it to an attribute ("unknown owner").
 */
export function search(
  summaries: PipelineSummary[],
  query: string
): SearchHit[] {
  const needle = fold(query.trim())
  if (needle.length === 0) return []
  const hits: SearchHit[] = []

  const words = needle.split(/\s+/)
  if (words.includes("unknown")) {
    const rest = words.filter((word) => word !== "unknown").join(" ")
    for (const summary of summaries) {
      const sections: SectionMatch[] = []
      const attributes = new Set<string>()
      for (const section of summary.sections) {
        const unknown = section.values
          .filter(
            (claim) =>
              claim.value === null &&
              (rest === "" || fold(claim.attribute).includes(rest))
          )
          .map((claim) => claim.attribute)
        if (unknown.length === 0) continue
        unknown.forEach((attribute) => attributes.add(attribute))
        sections.push({
          sectionId: section.id,
          ...titleOf(section),
          reason: `${unknown.join(", ")}: Unknown`,
        })
      }
      if (sections.length > 0) {
        hits.push({
          summary,
          matches: [
            {
              kind: "unknown",
              attributes: [...attributes],
              sections: sections.length,
            },
          ],
          sections,
          firstSectionId: sections[0].sectionId,
        })
      }
    }
    return hits
  }

  for (const summary of summaries) {
    const matches: SearchMatch[] = []
    if (
      !summary.unassigned &&
      (fold(summary.name).includes(needle) ||
        fold(summary.code ?? "").includes(needle) ||
        // What is claimed about the pipeline: its owner, its operator.
        (summary.pipeline?.claims ?? []).some(
          (claim) => claim.value !== null && fold(claim.value).includes(needle)
        ))
    ) {
      matches.push({ kind: "pipeline", sections: summary.sections.length })
    }

    const matched = summary.sections.filter((s) => named(s, needle))
    if (matched.length === 1) {
      const [s] = matched
      matches.push({ kind: "section", sectionId: s.id, ...titleOf(s) })
    } else if (matched.length > 1) {
      matches.push({ kind: "sections", count: matched.length })
    }

    const claims = new Map<string, Extract<SearchMatch, { kind: "claim" }>>()
    let firstClaimSection: string | null = null
    for (const section of summary.sections) {
      for (const claim of section.values) {
        // A value read from the pipeline is found as the pipeline's.
        if (
          claim.value === null ||
          claim.fromPipeline ||
          !fold(claim.value).includes(needle)
        ) {
          continue
        }
        firstClaimSection ??= section.id
        const key = `${claim.attribute}\u0000${claim.value}`
        const found = claims.get(key)
        if (found) found.sections += 1
        else {
          claims.set(key, {
            kind: "claim",
            attribute: claim.attribute,
            value: claim.value,
            sections: 1,
          })
        }
      }
    }
    matches.push(...claims.values())

    const sections: SectionMatch[] = []
    for (const section of summary.sections) {
      const byName = named(section, needle)
      const claim = section.values.find(
        (c) =>
          c.value !== null && !c.fromPipeline && fold(c.value).includes(needle)
      )
      if (!byName && !claim) continue
      sections.push({
        sectionId: section.id,
        ...titleOf(section),
        reason: byName || !claim ? null : `${claim.attribute}: ${claim.value}`,
      })
    }

    if (matches.length > 0) {
      hits.push({
        summary,
        matches: matches.slice(0, 3),
        sections,
        firstSectionId: matched[0]?.id ?? firstClaimSection,
      })
    }
  }
  return hits
}

export function formatCount(n: number): string {
  return n.toLocaleString("en-US")
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${formatCount(n)} ${n === 1 ? one : many}`
}

/**
 * What an empty search box says, the same way everywhere: "Find an
 * edition…", "Find a company…". Pass the thing, singular.
 */
export function findWords(thing: string): string {
  return `Find ${/^[aeiou]/i.test(thing) ? "an" : "a"} ${thing}…`
}

/** "a, b and c": how a short list of names reads in a sentence. */
export function listWords(items: string[]): string {
  if (items.length <= 1) return items[0] ?? ""
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`
}
