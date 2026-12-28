import { create } from "zustand"

import type { Tag } from "@/lib/tagged-text"
import { z } from "zod"

import { lineColour, type LineColour } from "@/data/agent/widget-spec"
import type { Bounds, FilterRow, ProposedEndKind, Scope } from "@/data/derive"
import {
  refKey,
  type AgentAttachment,
  type AgentRef,
  type Mentioned,
  type Question,
} from "@/data/question"
import type { SectionStatus } from "@/data/status"

import { ALL_OFF, FILTERS, filterState, type FilterState } from "./filters"
import { openingNetwork } from "@/data/load-network"
import type { Geometry } from "@/data/schema"
import { keysOf } from "@/lib/records"

/*
 * What the person has chosen on the Studio screen. Data lives in the network
 * (src/data); this is only selection and filters.
 */

/** "pipelines" is the list, however it is grouped. */

/**
 * What the map key can switch: the paths a tool proposed, and the sections
 * the filters leave out, drawn faint.
 */
export type LayerId = "proposed" | "faint"

/**
 * The change being made in a modal: which modal, and on
 * what. One at a time; null while none is open. Not in the URL.
 */
export type Editing =
  /** `prefill`: values the form opens with, by attribute (the Agent's edit offer). */
  | {
      kind: "edit-sections"
      sectionIds: readonly string[]
      prefill?: Readonly<Record<string, string>>
    }
  /** Move or add to a pipeline; `removing` opens it on Not in a pipeline. */
  | { kind: "move"; sectionIds: readonly string[]; removing?: boolean }
  | { kind: "make"; sectionIds: readonly string[] }
  | {
      kind: "edit-pipeline"
      pipelineId: string
      prefill?: Readonly<Record<string, string>>
    }

export interface FitRequest {
  bounds: Bounds
  /** Changes on every request so the map reacts even to the same bounds. */
  nonce: number
  /** Go back to exactly these bounds, with no margin: an Undo of a move. */
  exact?: boolean
  /**
   * The pipeline list follows the map to the new view. Off for a move that
   * only shows a selection: the list stays as the person left it.
   */
  follow: boolean
}

export type { AgentAttachment }

/**
 * A change to the view the Agent's chat made: which
 * answer made it, and the view before it, for that answer's Undo.
 */
export interface ChatView {
  /** The view change's id, as the Agent sent it. */
  id: string
  /**
   * The selection it made, by identity: once the person changes the
   * selection, this is no longer it. null when only the map moved.
   */
  selection: ReadonlySet<string> | null
  /** The rule that found the set, in the Agent's code's words. */
  rule: string
  /** Found, and not on the screen when it was made: "Show them". */
  hidden: readonly string[]
  /** What the change touched, part by part; Undo puts back every one. */
  parts: readonly ChatPart[]
}

/**
 * One part of the view a chat change touched: the state before it, for
 * Undo, and the state it left, by identity. A part that `stands` is
 * compared: once the person changes it, Undo would throw that away, so it
 * goes. The map's place never counts.
 */
export interface ChatPart {
  name: "filters" | "selection" | "pipeline" | "view" | "look"
  before: Partial<StudioState>
  after: Partial<StudioState>
  stands: boolean
}

/**
 * What the centre shows, chosen in the left list: every section, those in
 * no pipeline, or one pipeline's. It is the first filter row and never
 * changes the selection.
 */
export type Chosen =
  { kind: "all" } | { kind: "unplaced" } | { kind: "pipeline"; id: string }

export const ALL_SECTIONS: Chosen = { kind: "all" }

/**
 * How the chat coloured the map (KTD9): every line by a fact's groups, or
 * one set in a chart colour with every other line faint or not. The
 * person's, for this visit only; never in the link or the browser. While it
 * is on it wins over a pipeline's own colour.
 */
export type ChatColour =
  | {
      kind: "by"
      fact: string
      /** Each line labelled with its size (its network's size fact). */
      labels?: boolean
    }
  | {
      kind: "set"
      sectionIds: ReadonlySet<string>
      /** The set in words, as the line names it. */
      label: string
      colour: LineColour
      fade: boolean
    }

/** The right panel's two tabs. */
export type RightTab = "details" | "history"

/**
 * The thing clicked last, which the right panel's Details shows: a section,
 * a pipeline, a set (a left row's summary) or the selection. A cell edit, a
 * box, a filter, a group or a sort never sets it.
 */
export interface Clicked {
  kind: "section" | "pipeline" | "set" | "selection"
  id?: string
  /**
   * Whether the right panel opens on it. By default a selection leaves the
   * panel as it is and anything else opens it.
   */
  opened?: boolean
}

/** The table's order: one fact, A to Z unless `desc`. */
export interface Sort {
  fact: string
  desc: boolean
}

/** What this visit made of a view change: its line, or why not yet. */
export interface ViewSaid {
  line?: string
  note?: string
  kept?: boolean
  /** A geometry edit was open when it arrived: it waits for a press. */
  held?: boolean
  undone?: boolean
}

/** The map tool in hand. Select clicks sections; Lasso draws a loop round them. */

/** No pipeline selected as a whole: typed so a store field can hold one. */
const NO_PIPELINE: string | null = null

export type MapTool = "select" | "lasso"

/** The fact open in place in Details: which section, which fact. */
export interface OpenFact {
  sectionId: string
  attribute: string
}

export interface StudioState {
  /** Keep what has a section with this status. */
  status: SectionStatus | "all"
  /** Keep what has a section with a claim waiting for review. */
  needsDecisionOnly: boolean
  /** The person's choice: the list follows the map. */
  onlyInView: boolean
  /** The table under the map is open. It opens open; `t=0` in a link closes it. */
  tableOpen: boolean
  /** Keep pipelines with an Unknown value for one of these attributes. */
  unknownIn: readonly string[]
  /** Keep pipelines with a section of one of these companies. */
  companies: readonly string[]
  /** Keep pipelines with a section built in this range of years. */
  builtFrom: number | null
  builtTo: number | null
  /** Keep pipelines with a section added to Lineage in this range of days. */
  addedFrom: string | null
  addedTo: string | null
  /** Keep sections one of these editions (by id) is the first to show. */
  firstSeenEditions: readonly string[]
  /** Keep sections this long, in km. */
  lengthFrom: number | null
  lengthTo: number | null
  /** Keep sections with a proposed end of one of these kinds waiting. */
  proposedEnd: readonly ProposedEndKind[]
  /** Keep sections one of these people traced, by store's id. */
  tracers: readonly string[]
  /** Keep sections changed since a person last reviewed them. */
  changedOnly: boolean
  /** Keep sections running through one of these states. */
  states: readonly string[]
  layers: Record<LayerId, boolean>
  query: string
  /**
   * What the switch above the list shows: every section, only those in a
   * pipeline, or only those in none. The list, the map and the filters
   * offered follow it; the selection does not.
   */
  scope: Scope
  /** What the centre shows, from the left list. */
  chosen: Chosen
  /** Filter rows built one by one, beside today's filters. */
  rows: readonly FilterRow[]
  /** The fact the table groups by; null for none. */
  group: string | null
  /** The table's order; null for the network's own. */
  sort: Sort | null
  /** The thing clicked last; null falls back to the chosen set. */
  clicked: Clicked | null
  /** Which tab of the right panel shows. */
  rightTab: RightTab
  /** Pipelines whose lines the map does not draw; they stay listed. */
  hiddenPipelines: ReadonlySet<string>
  /** How the chat coloured the map; null for the map's own colours. */
  chatColour: ChatColour | null
  /**
   * The pipeline picked as a whole in the list; null once the
   * selection is changed any other way. Kept so a link can name it.
   */
  selectedPipelineId: string | null
  /** The selected sections. They may belong to several pipelines. */
  selection: ReadonlySet<string>
  /**
   * The selection whose "Ask the Agent" bar the person put away. The bar
   * offers every selection, whatever made it (a click, a box, a link, the
   * chat), until it is dismissed; a new selection brings it back. See
   * `agentBarShown`.
   */
  agentBarDismissed: ReadonlySet<string> | null
  /**
   * Sections the row or button under the pointer is about (a table row, the
   * left list, the chat): the map lights them. Looking only: never the
   * selection, never in the link.
   */
  pointedIds: readonly string[] | null
  /** The line a History entry replaced, while it is pointed at: drawn grey. */
  earlierLine: Geometry | null
  /** The filters are open in place of the list, in the list's panel. */
  filtersOpen: boolean
  /** The change to the view the chat made last, while it can be undone. */
  chatView: ChatView | null
  /**
   * What this visit made of each view change, by its id: the line it said,
   * or that it waits (`held`: a geometry edit was open) or was undone. One
   * that is here is never made again without a press.
   */
  viewsSaid: ReadonlyMap<string, ViewSaid>
  /**
   * The one section in focus: the only selected one, or the one opened in
   * the properties panel while several are selected.
   */
  selectedSectionId: string | null
  tool: MapTool
  /** The map's current view; null until the map has drawn once. */
  view: Bounds | null
  fit: FitRequest | null
  agentAttachments: AgentAttachment[]
  agentSelection: AgentAttachment[]
  filtersLeftOut: ReadonlySet<string>
  /** Claims, sources and proposals attached to the next question. */
  agentRefs: AgentRef[]
  /** Words a starter question put in the message box; null leaves it alone. */
  agentDraft: string | null
  agentDraftTags: readonly Tag<Mentioned>[]
  /** Goes up each time something is handed to the Agent; the chat takes focus. */
  agentAsked: number
  /** Bumped by Open in inbox on a card: the Agent's inbox opens. */
  inboxAsked: number
  /** Questions sent in this visit, each with what was attached to it. */
  sentQuestions: SentQuestion[]
  /** The fact open in Details: null while none is. */
  openFact: OpenFact | null
  /** The modal a change is being made in; null while none is open. */
  editing: Editing | null
  /** Which network is on screen, by store's key. */
  networkKey: string
  /**
   * The section whose geometry is being edited on the map; null while none
   * is. While it is open nothing takes the person off that section: see
   * `leavesTheEdit`.
   */
  geometryEditOf: string | null
  /** Goes up each time that was refused; the map says "Save or cancel first". */
  geometryEditRefused: number

  /** Edit this section's geometry: it is selected, and Details reads it. */
  openGeometryEdit: (sectionId: string) => void
  closeGeometryEdit: () => void

  /*
   * An action that returns a boolean says whether it was done: false when an
   * open geometry edit refused it. A caller that goes on to something else (a
   * fit, a panel, a line in the chat) goes on only when it was.
   */
  /** Choose a status; the one already chosen goes back to all. */
  setStatus: (status: SectionStatus | "all") => void
  setOnlyInView: (on: boolean) => void
  setTableOpen: (open: boolean) => void
  toggleCompany: (company: string) => void
  setAdded: (from: string | null, to: string | null) => void
  setFirstSeenEditions: (editions: readonly string[]) => void
  setLength: (from: number | null, to: number | null) => void
  setTracers: (tracers: readonly string[]) => void
  setChangedOnly: (on: boolean) => void
  clearFilters: () => void
  /**
   * Switch to another network: nothing selected, no filter, no search, All,
   * nothing attached for the Agent, no window open. What is the person's own
   * stays: the layers drawn, the tool, the list as a table.
   */
  resetForNetwork: (networkKey: string) => boolean
  /** Turn one filter off, by its key in `FILTERS`. */
  takeOff: (filterKey: string) => void
  setQuery: (query: string) => void
  setScope: (scope: Scope) => void
  /** Choose what the centre shows; the selection stays as it is. */
  choose: (chosen: Chosen) => boolean
  setRows: (rows: readonly FilterRow[]) => void
  setGroup: (group: string | null) => void
  setSort: (sort: Sort | null) => void
  setClicked: (clicked: Clicked | null) => boolean
  setRightTab: (tab: RightTab) => void
  /** Hide a pipeline's lines on the map, or show them again. */
  toggleHidden: (pipelineId: string) => void
  /** Bring the pipelines into the list, where the switch leaves them out. */
  showPipelines: () => void
  /** Select exactly these sections; none clears the selection. */
  select: (sectionIds: readonly string[]) => boolean
  /** Select a pipeline as a whole: these are its sections. */
  selectPipeline: (pipelineId: string, sectionIds: readonly string[]) => boolean
  /** Add these sections to what is selected. */
  addToSelection: (sectionIds: readonly string[]) => boolean
  /** All of these selected: take them off. Otherwise add them. */
  toggleSelected: (sectionIds: readonly string[]) => boolean
  /** Select exactly this one section and open it. */
  selectSection: (sectionId: string) => boolean
  /**
   * Open a section to read it, ticked or not, without changing the selection.
   * The map marks it as the one being read.
   */
  focusSection: (sectionId: string) => boolean
  /** Select a section and open its fact. `keep` leaves the selection as it is. */
  selectAttribute: (
    sectionId: string,
    attribute: string,
    keep?: boolean
  ) => boolean
  setTool: (tool: MapTool) => void
  setView: (view: Bounds) => void
  /** `follow` also moves the "in view" list to the new place. */
  requestFit: (bounds: Bounds | null, follow?: boolean) => void
  /**
   * Make the question's selection what is selected: while the Agent is open,
   * a question is about it, beside what was attached by hand.
   */
  attachSelection: (items: AgentAttachment[]) => void
  askAboutSelection: (items: AgentAttachment[]) => void
  putBack: (question: QuestionBeingWritten) => void
  leaveOutFilter: (key: string) => void
  /** The last hand-over the message box took the cursor for. */
  agentAskFocused: number
  agentAskTaken: () => void
  /** Put the "Ask the Agent" bar away for the selection as it is now. */
  dismissAgentBar: () => void
  /** Open the Agent's inbox, where what a tool proposed is decided. */
  openInbox: () => void
  /** Light these sections on the map, or none (null). Looking only. */
  pointAtMany: (sectionIds: readonly string[] | null) => void
  drawEarlierLine: (line: Geometry | null) => void
  setFiltersOpen: (filtersOpen: boolean) => void
  /**
   * Make a change to the view the chat asked for, in one move, keeping the
   * view before it: the selection (`select`), what stops hiding sections
   * (`show`) and where the map goes (`fit`).
   */
  applyChatView: (change: {
    id: string
    select?: readonly string[]
    rule?: string
    hidden?: readonly string[]
    show?: Partial<FilterState>
    /**
     * What the left list chose, the grouping, the pipelines hidden, the
     * map's colours.
     */
    look?: Partial<
      Pick<StudioState, "chosen" | "group" | "hiddenPipelines" | "chatColour">
    >
    fit?: Bounds | null
    /** The person asked to go there: the list may follow the map. */
    follow?: boolean
  }) => boolean
  /** Keep what this visit made of a view change. */
  sayView: (id: string, said: ViewSaid) => void
  /** Put the view back as it was before the chat's last change. */
  undoChatView: () => boolean
  /**
   * Attach, and ask the chat to take the cursor. With `words` a starter
   * question goes in the message box; the person can change it.
   */
  askAgent: (
    items: AgentAttachment[],
    more?: {
      refs?: readonly AgentRef[]
      words?: string
      tags?: readonly Tag<Mentioned>[]
    }
  ) => void
  detachFromAgent: (pipelineId: string) => void
  detachRef: (key: string) => void
  /** Keep a sent question in the thread and clear what was attached. */
  sendQuestion: (sent: SentQuestion) => void
  /** Empty the composer after a question went to the Agent service. */
  clearAgentDraft: () => void
  /**
   * The person took the map view off the question being written; it
   * comes back with the next one (plan 003, C12).
   */
  mapViewOff: boolean
  leaveOutMapView: () => void
  /**
   * Pick on the map: while on, a click on a section adds it
   * to the question being written, or takes it off, and selects nothing.
   */
  agentPicking: boolean
  setAgentPicking: (on: boolean) => void
  /**
   * Adds one section to the question, or takes it off: `group` is its row, by
   * id and sections, so one can come off a whole pipeline.
   */
  pickForAgent: (
    sectionId: string,
    group: { id: string; sectionIds: readonly string[] }
  ) => void
  /** Takes everything off the question being written, the map view too, and ends picking. */
  clearAgentContext: (filters: readonly string[]) => void
  /** Open a change's modal, or close it (null). */
  edit: (editing: Editing | null) => void
  /** Open one fact of a section in place in Details, showing that section. */
  openCitation: (sectionId: string, attribute: string) => boolean
  closeCitation: () => void
}

/** A question as sent, with what the screen needs to show it again. */
export interface SentQuestion {
  question: Question
  attachments: AgentAttachment[]
  refs: AgentRef[]
}

function mergeRefs(had: AgentRef[], refs: readonly AgentRef[]): AgentRef[] {
  const keys = new Set(had.map(refKey))
  return [...had, ...refs.filter((ref) => !keys.has(refKey(ref)))]
}

function withoutHeld(
  item: AgentAttachment,
  had: readonly AgentAttachment[]
): AgentAttachment {
  if (item.sectionIds === "all") return item
  const held = new Set(
    had.flatMap((a) =>
      a.pipelineId === item.pipelineId || a.sectionIds === "all"
        ? []
        : a.sectionIds
    )
  )
  return { ...item, sectionIds: item.sectionIds.filter((id) => !held.has(id)) }
}

function mergeAttachments(
  had: AgentAttachment[],
  items: AgentAttachment[]
): AgentAttachment[] {
  const next = [...had]
  for (const given of items) {
    const item = withoutHeld(given, next)
    if (item.sectionIds.length === 0) continue
    const at = next.findIndex((a) => a.pipelineId === item.pipelineId)
    if (at === -1) {
      next.push(item)
      continue
    }
    const before = next[at].sectionIds
    next[at] = {
      pipelineId: item.pipelineId,
      sectionIds:
        before === "all" || item.sectionIds === "all"
          ? "all"
          : [...new Set([...before, ...item.sectionIds])],
    }
  }
  return next
}

function withoutSection(
  had: AgentAttachment[],
  sectionId: string,
  group: { id: string; sectionIds: readonly string[] }
): AgentAttachment[] | null {
  const idsOf = (a: AgentAttachment) =>
    a.sectionIds !== "all"
      ? a.sectionIds
      : a.pipelineId === group.id
        ? group.sectionIds
        : []
  if (!had.some((a) => idsOf(a).includes(sectionId))) return null
  return had.flatMap((a) => {
    if (!idsOf(a).includes(sectionId)) return [a]
    const sectionIds = idsOf(a).filter((id) => id !== sectionId)
    return sectionIds.length > 0 ? [{ ...a, sectionIds }] : []
  })
}

export const attachedToQuestion = (
  s: Pick<StudioState, "agentAttachments" | "agentSelection">
): AgentAttachment[] => mergeAttachments(s.agentAttachments, s.agentSelection)

export const carriesNothing = (
  s: Pick<StudioState, "agentAttachments" | "agentSelection" | "agentRefs">
): boolean =>
  s.agentAttachments.length === 0 &&
  s.agentSelection.length === 0 &&
  s.agentRefs.length === 0

const NONE_LEFT_OUT: ReadonlySet<string> = new Set()

export type QuestionBeingWritten = Pick<
  StudioState,
  | "agentAttachments"
  | "agentSelection"
  | "agentRefs"
  | "agentDraft"
  | "agentDraftTags"
  | "mapViewOff"
  | "filtersLeftOut"
>

const NOTHING_ON_QUESTION: QuestionBeingWritten = {
  agentAttachments: [],
  agentSelection: [],
  agentRefs: [],
  agentDraft: null,
  agentDraftTags: [],
  mapViewOff: false,
  filtersLeftOut: NONE_LEFT_OUT,
}

/** The "Ask the Agent" bar shows: something is selected, and not put away. */
export const agentBarShown = (
  s: Pick<StudioState, "selection" | "agentBarDismissed">
): boolean => s.selection.size > 0 && s.selection !== s.agentBarDismissed

export const factInDetails = (
  s: Pick<StudioState, "clicked" | "openFact">
): OpenFact | null =>
  s.clicked?.kind === "section" && s.clicked.id === s.openFact?.sectionId
    ? s.openFact
    : null

/** The section in focus follows the selection: the only one, or none. */
const selected = (ids: Iterable<string>) => {
  const selection = new Set(ids)
  return {
    selection,
    selectedSectionId: selection.size === 1 ? [...selection][0] : null,
    // Any other way of selecting is not "this pipeline as a whole".
    selectedPipelineId: NO_PIPELINE,
  }
}

const defaultLayers: Record<LayerId, boolean> = {
  proposed: true,
  faint: false,
}

const LAYERS_KEY = "studio.map-key"

/** Where this browser keeps the pipelines hidden on the map, by network. */
export const HIDDEN_KEY = "studio.map-hidden"

/**
 * One thing this browser keeps per network under `key`: each network's entry
 * read on its own, so a bad one loses only that network's (a blocked or full
 * storage keeps it for this visit only).
 */
function perNetwork<T>(key: string, schema: z.ZodType<T>) {
  const record = z.record(z.string(), z.unknown())
  const all = (): Record<string, unknown> => {
    try {
      const held = record.safeParse(
        JSON.parse(localStorage.getItem(key) ?? "{}")
      )
      return held.success ? held.data : {}
    } catch {
      return {}
    }
  }
  return {
    read(network: string): T | undefined {
      const entry = schema.safeParse(all()[network])
      return entry.success ? entry.data : undefined
    },
    write(network: string, value: T | undefined) {
      const held = all()
      if (value === undefined) delete held[network]
      else held[network] = value
      try {
        localStorage.setItem(key, JSON.stringify(held))
      } catch {
        // Storage blocked or full: kept for this visit only.
      }
    },
  }
}

/** By network, the ids of the pipelines hidden. */
const hiddenHeld = perNetwork(HIDDEN_KEY, z.array(z.string()))

/** The pipelines this browser last hid in a network. */
export function readHidden(network: string): ReadonlySet<string> {
  return new Set(hiddenHeld.read(network) ?? [])
}

function writeHidden(network: string, hidden: ReadonlySet<string>) {
  hiddenHeld.write(network, [...hidden])
}

/** Where this browser keeps how the chat coloured the map, by network. */
export const COLOUR_KEY = "studio.chat-colour"

/** A colouring as kept: a set's sections as a list. */
const colourHeld = perNetwork(
  COLOUR_KEY,
  z.union([
    z.object({
      kind: z.literal("by"),
      fact: z.string(),
      labels: z.boolean().optional(),
    }),
    z.object({
      kind: z.literal("set"),
      sectionIds: z.array(z.string()),
      label: z.string(),
      colour: lineColour,
      fade: z.boolean(),
    }),
  ])
)

/** How the chat last coloured the map in a network, in this browser; null for none. */
export function readColour(network: string): ChatColour | null {
  const colour = colourHeld.read(network)
  if (!colour) return null
  return colour.kind === "set"
    ? { ...colour, sectionIds: new Set(colour.sectionIds) }
    : colour
}

function writeColour(network: string, colour: ChatColour | null) {
  colourHeld.write(
    network,
    colour === null
      ? undefined
      : colour.kind === "set"
        ? { ...colour, sectionIds: [...colour.sectionIds] }
        : colour
  )
}

/** The two switches as this browser last left them. */
function readLayers(): Record<LayerId, boolean> {
  try {
    const held = JSON.parse(localStorage.getItem(LAYERS_KEY) ?? "{}")
    return {
      proposed:
        typeof held.proposed === "boolean"
          ? held.proposed
          : defaultLayers.proposed,
      faint: typeof held.faint === "boolean" ? held.faint : defaultLayers.faint,
    }
  } catch {
    return defaultLayers
  }
}

let nonce = 0

const sameIds = (a: ReadonlySet<string>, b: ReadonlySet<string>) =>
  a.size === b.size && [...a].every((id) => b.has(id))

const sameThing = (a: Clicked | Chosen | null, b: Clicked | Chosen | null) =>
  a?.kind === b?.kind &&
  (a && "id" in a ? a.id : undefined) === (b && "id" in b ? b.id : undefined)

/**
 * Whether a change takes the person off the section whose geometry is being
 * edited: another selection, another section or set opened, another choice in
 * the left list, another network. One that comes to the same (the edited
 * section clicked again) does not. The filters and `scope` do not either:
 * they change what is drawn and listed, never the selection, and the edit
 * draws its own points.
 */
function leavesTheEdit(s: StudioState, change: Partial<StudioState>): boolean {
  const next = { ...s, ...change }
  return (
    next.networkKey !== s.networkKey ||
    !sameIds(next.selection, s.selection) ||
    next.selectedSectionId !== s.selectedSectionId ||
    !sameThing(next.clicked, s.clicked) ||
    !sameThing(next.chosen, s.chosen)
  )
}

type Change = Partial<StudioState> | ((s: StudioState) => Partial<StudioState>)

/**
 * The store's `set`, for every action: while a geometry edit is open, a
 * change that would leave it is dropped whole and counted. Here and not in
 * each action, so a new way to select is covered without knowing of it.
 * Returns whether the change was made.
 */
const keepingTheEdit =
  (write: (change: Change) => void) =>
  (change: Change): boolean => {
    let made = true
    write((s) => {
      const next = typeof change === "function" ? change(s) : change
      made = s.geometryEditOf === null || !leavesTheEdit(s, next)
      return made ? next : { geometryEditRefused: s.geometryEditRefused + 1 }
    })
    return made
  }

const studio = (set: (change: Change) => boolean): StudioState => ({
  status: "all",
  needsDecisionOnly: false,
  onlyInView: false,
  tableOpen: false,
  unknownIn: [],
  companies: [],
  builtFrom: null,
  builtTo: null,
  addedFrom: null,
  addedTo: null,
  firstSeenEditions: [],
  lengthFrom: null,
  lengthTo: null,
  proposedEnd: [],
  tracers: [],
  changedOnly: false,
  states: [],
  layers: readLayers(),
  query: "",
  scope: "all",
  chosen: ALL_SECTIONS,
  rows: [],
  group: null,
  sort: null,
  clicked: null,
  rightTab: "details",
  // Kept in this browser per network, as a pipeline's colour is (the
  // owner, 2026-12-13).
  hiddenPipelines: readHidden(openingNetwork()),
  chatColour: readColour(openingNetwork()),
  selectedPipelineId: null,
  selection: new Set(),
  agentBarDismissed: null,
  pointedIds: null,
  earlierLine: null,
  filtersOpen: false,
  chatView: null,
  viewsSaid: new Map(),
  selectedSectionId: null,
  tool: "select",
  view: null,
  fit: null,
  agentAttachments: [],
  agentSelection: [],
  filtersLeftOut: NONE_LEFT_OUT,
  agentRefs: [],
  agentDraft: null,
  agentDraftTags: [],
  agentAsked: 0,
  inboxAsked: 0,
  agentAskFocused: 0,
  sentQuestions: [],
  openFact: null,
  editing: null,
  networkKey: openingNetwork(),

  resetForNetwork: (networkKey) =>
    set((s) => ({
      ...useStudio.getInitialState(),
      // The person's own: which lines the map draws, and the tool in hand.
      layers: s.layers,
      tool: s.tool,
      tableOpen: s.tableOpen,
      hiddenPipelines: readHidden(networkKey),
      chatColour: readColour(networkKey),
      networkKey,
    })),
  setStatus: (status) =>
    set((s) => ({ status: s.status === status ? "all" : status })),
  setOnlyInView: (onlyInView) => set({ onlyInView }),
  setTableOpen: (tableOpen) => set({ tableOpen }),
  toggleCompany: (company) =>
    set((s) => ({
      companies: s.companies.includes(company)
        ? s.companies.filter((c) => c !== company)
        : [...s.companies, company],
    })),
  setAdded: (addedFrom, addedTo) => set({ addedFrom, addedTo }),
  setFirstSeenEditions: (firstSeenEditions) => set({ firstSeenEditions }),
  setLength: (lengthFrom, lengthTo) => set({ lengthFrom, lengthTo }),
  setTracers: (tracers) => set({ tracers }),
  setChangedOnly: (changedOnly) => set({ changedOnly }),
  // Every filter behind the filter button, the status among them.
  clearFilters: () => set(ALL_OFF),
  takeOff: (filterKey) =>
    set(FILTERS.find((filter) => filter.key === filterKey)?.off ?? {}),
  setQuery: (query) => set({ query }),
  // The selection stays as it is: the switch changes what is shown.
  setScope: (scope) => set({ scope }),
  choose: (chosen) => set({ chosen }),
  setRows: (rows) => set({ rows }),
  setGroup: (group) => set({ group }),
  setSort: (sort) => set({ sort }),
  setClicked: (clicked) => set({ clicked }),
  setRightTab: (rightTab) => set({ rightTab }),
  toggleHidden: (pipelineId) =>
    set((s) => {
      const hidden = new Set(s.hiddenPipelines)
      if (!hidden.delete(pipelineId)) hidden.add(pipelineId)
      return { hiddenPipelines: hidden }
    }),
  showPipelines: () =>
    set((s) => (s.scope === "unplaced" ? { scope: "all" } : {})),
  select: (sectionIds) =>
    set(() => {
      const settled = selected(sectionIds)
      const only = settled.selectedSectionId
      // Details reads what was selected: one section, the selection, or,
      // cleared, the left list's choice again. A lone section (a lasso that
      // caught one) opens, as a click does.
      const clicked: Clicked | null = only
        ? { kind: "section", id: only }
        : settled.selection.size > 1
          ? { kind: "selection" }
          : null
      return { ...settled, clicked }
    }),
  selectPipeline: (pipelineId, sectionIds) =>
    set({
      ...selected(sectionIds),
      selectedPipelineId: pipelineId,
    }),
  addToSelection: (sectionIds) =>
    set((s) => ({
      ...selected([...s.selection, ...sectionIds]),
    })),
  toggleSelected: (sectionIds) =>
    set((s) => {
      const next = new Set(s.selection)
      if (sectionIds.every((id) => next.has(id))) {
        sectionIds.forEach((id) => next.delete(id))
      } else {
        sectionIds.forEach((id) => next.add(id))
      }
      const settled = selected(next)
      // The section being read stays open while it is still ticked.
      if (s.selectedSectionId && next.has(s.selectedSectionId)) {
        settled.selectedSectionId = s.selectedSectionId
      }
      return settled
    }),
  selectSection: (sectionId) =>
    set({
      ...selected([sectionId]),
      clicked: { kind: "section", id: sectionId },
    }),
  focusSection: (sectionId) =>
    set({
      selectedSectionId: sectionId,
    }),
  selectAttribute: (sectionId, attribute, keep = false) =>
    set({
      ...(keep ? { selectedSectionId: sectionId } : selected([sectionId])),
      clicked: { kind: "section", id: sectionId },
      openFact: { sectionId, attribute },
      rightTab: "details",
    }),
  setTool: (tool) => set({ tool }),
  setView: (view) => set({ view }),
  requestFit: (bounds, follow = false) =>
    set(bounds ? { fit: { bounds, nonce: (nonce += 1), follow } } : {}),
  agentAskTaken: () => set((s) => ({ agentAskFocused: s.agentAsked })),
  dismissAgentBar: () => set((s) => ({ agentBarDismissed: s.selection })),
  openInbox: () => set((s) => ({ inboxAsked: s.inboxAsked + 1 })),
  pointAtMany: (pointedIds) => set({ pointedIds }),
  drawEarlierLine: (earlierLine) => set({ earlierLine }),
  setFiltersOpen: (filtersOpen) => set({ filtersOpen }),
  sayView: (id, said) =>
    set((s) => ({ viewsSaid: new Map(s.viewsSaid).set(id, said) })),
  applyChatView: ({
    id,
    select,
    rule = "",
    hidden = [],
    show,
    look,
    fit,
    follow = false,
  }) =>
    set((s) => {
      const settled = select ? selected(select) : null
      const made: ChatPart[] = [
        {
          name: "filters",
          before: filterState(s),
          after: { ...filterState(s), ...show },
          stands: true,
        },
        {
          name: "selection",
          before: {
            selection: s.selection,
            selectedSectionId: s.selectedSectionId,
          },
          after: { selection: settled?.selection ?? s.selection },
          stands: true,
        },
        {
          name: "pipeline",
          before: { selectedPipelineId: s.selectedPipelineId },
          after: {},
          stands: true,
        },
        { name: "view", before: { view: s.view }, after: {}, stands: false },
        ...(look
          ? [
              {
                name: "look" as const,
                before: Object.fromEntries(
                  keysOf(look).map((key) => [key, s[key]])
                ),
                after: look,
                stands: true,
              },
            ]
          : []),
      ]
      // A second move of the same answer ("Show them") keeps the first
      // "before": its Undo goes back to the view before the answer.
      const earlier = s.chatView?.id === id ? s.chatView.parts : []
      const parts = [
        ...made.map((part) => ({
          ...part,
          before:
            earlier.find((old) => old.name === part.name)?.before ??
            part.before,
        })),
        // A move that leaves the look alone (Select, after a colour) keeps
        // the look's part, so Undo still takes the colour off.
        ...earlier.filter(
          (old) => !made.some((part) => part.name === old.name)
        ),
      ]
      return {
        ...show,
        ...look,
        ...settled,
        ...(fit && { fit: { bounds: fit, nonce: (nonce += 1), follow } }),
        pointedIds: null,
        earlierLine: null,
        chatView: {
          id,
          // A second move that selects nothing (filters, after a selection)
          // keeps the selection the answer made, and its rule.
          selection:
            settled?.selection ??
            (s.chatView?.id === id ? s.chatView.selection : null),
          rule: rule || (s.chatView?.id === id ? s.chatView.rule : ""),
          hidden: settled || s.chatView?.id !== id ? hidden : s.chatView.hidden,
          parts,
        },
      }
    }),
  undoChatView: () =>
    set((s) => {
      if (!s.chatView) return {}
      const { view, ...before }: Partial<StudioState> = Object.assign(
        {},
        ...s.chatView.parts.map((part) => part.before)
      )
      return {
        ...before,
        // Back to the view before: no bar offers it again.
        agentBarDismissed: before.selection,
        chatView: null,
        ...(view && {
          fit: {
            bounds: view,
            nonce: (nonce += 1),
            follow: false,
            exact: true,
          },
        }),
      }
    }),
  attachSelection: (items) => set({ agentSelection: items }),
  askAboutSelection: (items) =>
    set((s) => ({
      agentSelection: items,
      agentDraft: null,
      agentDraftTags: [],
      agentAsked: s.agentAsked + 1,
    })),
  putBack: (question) =>
    set((s) => ({
      ...question,
      agentAttachments: mergeAttachments(
        s.agentAttachments,
        question.agentAttachments
      ),
      agentSelection:
        s.agentSelection.length > 0
          ? s.agentSelection
          : question.agentSelection,
      agentRefs: mergeRefs(s.agentRefs, question.agentRefs),
      agentAsked: s.agentAsked + 1,
    })),
  leaveOutFilter: (key) =>
    set((s) => ({ filtersLeftOut: new Set([...s.filtersLeftOut, key]) })),
  askAgent: (items, more = {}) =>
    set((s) => ({
      agentAttachments: mergeAttachments(s.agentAttachments, items),
      agentRefs: mergeRefs(s.agentRefs, more.refs ?? []),
      agentDraft: more.words ?? null,
      agentDraftTags: more.tags ?? [],
      agentAsked: s.agentAsked + 1,
    })),
  detachRef: (key) =>
    set((s) => ({
      agentRefs: s.agentRefs.filter((ref) => refKey(ref) !== key),
    })),
  sendQuestion: (sent) =>
    set((s) => ({
      sentQuestions: [...s.sentQuestions, sent],
      ...NOTHING_ON_QUESTION,
    })),
  clearAgentDraft: () => set(NOTHING_ON_QUESTION),
  mapViewOff: false,
  leaveOutMapView: () => set({ mapViewOff: true }),
  agentPicking: false,
  setAgentPicking: (agentPicking) => set({ agentPicking }),
  pickForAgent: (sectionId, group) =>
    set((s) => {
      const attached = withoutSection(s.agentAttachments, sectionId, group)
      const selection = withoutSection(s.agentSelection, sectionId, group)
      if (attached || selection)
        return {
          agentAttachments: attached ?? s.agentAttachments,
          agentSelection: selection ?? s.agentSelection,
        }
      return {
        agentAttachments: mergeAttachments(s.agentAttachments, [
          { pipelineId: group.id, sectionIds: [sectionId] },
        ]),
      }
    }),
  clearAgentContext: (filters) =>
    set((s) => ({
      agentAttachments: [],
      agentSelection: [],
      agentRefs: [],
      filtersLeftOut: new Set(filters),
      mapViewOff: s.mapViewOff || carriesNothing(s),
      agentPicking: false,
    })),
  edit: (editing) => set({ editing }),
  detachFromAgent: (pipelineId) =>
    set((s) => ({
      agentAttachments: s.agentAttachments.filter(
        (a) => a.pipelineId !== pipelineId
      ),
    })),
  // A fact opens in place in Details, on its section.
  openCitation: (sectionId, attribute) =>
    set({
      openFact: { sectionId, attribute },
      clicked: { kind: "section", id: sectionId },
      rightTab: "details",
    }),
  closeCitation: () => set({ openFact: null }),
  geometryEditOf: null,
  geometryEditRefused: 0,
  openGeometryEdit: (sectionId) =>
    set((s) => ({
      // Selected and opened already, both stay as they are.
      ...(!(
        sameIds(s.selection, new Set([sectionId])) &&
        s.selectedSectionId === sectionId
      ) && selected([sectionId])),
      ...(!sameThing(s.clicked, { kind: "section", id: sectionId }) && {
        clicked: { kind: "section", id: sectionId },
      }),
      geometryEditOf: sectionId,
    })),
  closeGeometryEdit: () => set({ geometryEditOf: null }),
})

export const useStudio = create<StudioState>((write) =>
  studio(keepingTheEdit(write))
)

// However they change (the eye, Details, the Agent, an Undo), the hidden
// pipelines are kept for the network they were hidden in.
useStudio.subscribe((now, before) => {
  if (
    now.hiddenPipelines !== before.hiddenPipelines &&
    now.networkKey === before.networkKey
  )
    writeHidden(now.networkKey, now.hiddenPipelines)
  // And how the chat coloured the map, kept across a reload (plan 003, C11b).
  if (
    now.chatColour !== before.chatColour &&
    now.networkKey === before.networkKey
  )
    writeColour(now.networkKey, now.chatColour)
})

/** Zoom and centre change on every frame of a pan, so they get their own store. */
interface CameraState {
  zoom: number | null
  center: [number, number] | null
  setCamera: (zoom: number, center: [number, number]) => void
}

export const useCamera = create<CameraState>((set) => ({
  zoom: null,
  center: null,
  setCamera: (zoom, center) => set({ zoom, center }),
}))

/**
 * The chat's last change still stands: the person has changed neither the
 * selection nor a filter since. Only then is its Undo offered, since Undo
 * puts back the whole view from before it.
 */
export function chatViewStands(
  s: Pick<StudioState, "chatView" | "selection"> & FilterState
): boolean {
  if (s.chatView === null) return false
  const now: Partial<StudioState> = s
  return s.chatView.parts.every(
    (part) =>
      !part.stands ||
      keysOf(part.after).every((key) => part.after[key] === now[key])
  )
}
