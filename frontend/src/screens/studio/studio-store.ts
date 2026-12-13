import { create } from "zustand"
import { z } from "zod"

import type { Bounds, FilterRow, ProposedEndKind, Scope } from "@/data/derive"
import {
  refKey,
  type AgentAttachment,
  type AgentRef,
  type Question,
} from "@/data/question"
import type { SectionStatus } from "@/data/status"

import { ALL_OFF, FILTERS, filterState, type FilterState } from "./filters"
import { openingNetwork } from "@/data/load-network"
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
 * The change being made in a modal (Figma section 20): which modal, and on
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
  | SectionsDraft

/**
 * The Sections modal of one pipeline: what Save will add and remove. Kept
 * here, not in the modal, because Pick on the map folds the modal away and
 * the map changes the same draft (Figma `475:17477`).
 */
export interface SectionsDraft {
  kind: "sections"
  pipelineId: string
  add: readonly string[]
  remove: readonly string[]
  /** Picking on the map: the draft as it was, for Cancel. null otherwise. */
  picking: { add: readonly string[]; remove: readonly string[] } | null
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
 * A change to the view the Agent's chat made (Figma section 33): which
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
  /** A window was open when it arrived: it waits for a press. */
  held?: boolean
  undone?: boolean
}

/** The map tool in hand. Select clicks sections; Lasso draws a loop round them. */

/** No pipeline selected as a whole: typed so a store field can hold one. */
const NO_PIPELINE: string | null = null

export type MapTool = "select" | "lasso"

/** The fact open in place in Details: which section, which fact. */
export interface OpenCitation {
  sectionId: string
  attribute: string
}

export interface StudioState {
  /** Keep what has a section with this status. */
  status: SectionStatus | "all"
  /** Keep what has a section with a proposal waiting. */
  needsDecisionOnly: boolean
  /** The person's choice: the list follows the map. See `listFollowsMap`. */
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
  /** Keep sections whose cited diameter is one of these. */
  diameters: readonly string[]
  /** Keep sections running through one of these states. */
  states: readonly string[]
  layers: Record<LayerId, boolean>
  query: string
  /** Search past the filters, through everything the switch shows. */
  searchPastFilters: boolean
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
   * The section whose row the pointer is on, so the map can mark its line.
   * Looking only: never the selection, never in the link.
   */
  pointedSectionId: string | null
  /**
   * Sections a button in the chat would select, while the pointer is on it:
   * the map lights them before anything is selected. Looking only.
   */
  pointedIds: readonly string[] | null
  /** The filters are open in place of the list, in the list's panel. */
  filtersOpen: boolean
  /** The change to the view the chat made last, while it can be undone. */
  chatView: ChatView | null
  /**
   * What this visit made of each view change, by its id: the line it said,
   * or that it waits (`held`: a window was open) or was undone. One that is
   * here is never made again without a press.
   */
  viewsSaid: ReadonlyMap<string, ViewSaid>
  /**
   * The one section in focus: the only selected one, or the one opened in
   * the properties panel while several are selected.
   */
  selectedSectionId: string | null
  tool: MapTool
  selectedAttribute: string | null
  expandedSectionIds: ReadonlySet<string>
  /**
   * Goes up each time a section is picked to be read (map, list, search,
   * chat), so the properties panel brings it into view even when it is
   * the same section as before.
   */
  sectionPicked: number
  /** The map's current view; null until the map has drawn once. */
  view: Bounds | null
  fit: FitRequest | null
  agentAttachments: AgentAttachment[]
  /** Claims, sources and proposals attached to the next question. */
  agentRefs: AgentRef[]
  /** Words a starter question put in the message box; null leaves it alone. */
  agentDraft: string | null
  /** Goes up each time something is handed to the Agent; the chat takes focus. */
  agentAsked: number
  /** Bumped by Open in inbox on a card: the Agent's inbox opens. */
  inboxAsked: number
  /** Questions sent in this visit, each with what was attached to it. */
  sentQuestions: SentQuestion[]
  /** The fact open in Details: null while none is. */
  openedCitation: OpenCitation | null
  /** The modal a change is being made in; null while none is open. */
  editing: Editing | null
  /** Which network is on screen, by store's key. */
  networkKey: string

  /** Choose a status; the one already chosen goes back to all. */
  setStatus: (status: SectionStatus | "all") => void
  setNeedsDecisionOnly: (on: boolean) => void
  setOnlyInView: (on: boolean) => void
  setTableOpen: (open: boolean) => void
  toggleUnknownIn: (attribute: string) => void
  toggleCompany: (company: string) => void
  setCompanies: (companies: readonly string[]) => void
  setBuilt: (from: number | null, to: number | null) => void
  setAdded: (from: string | null, to: string | null) => void
  setFirstSeenEditions: (editions: readonly string[]) => void
  setLength: (from: number | null, to: number | null) => void
  setProposedEnd: (kinds: readonly ProposedEndKind[]) => void
  setTracers: (tracers: readonly string[]) => void
  setChangedOnly: (on: boolean) => void
  setDiameters: (diameters: readonly string[]) => void
  setStates: (states: readonly string[]) => void
  toggleLayer: (layer: LayerId) => void
  clearFilters: () => void
  /**
   * Switch to another network: nothing selected, no filter, no search, All,
   * nothing attached for the Agent, no window open. What is the person's own
   * stays: the layers drawn, the tool, the list as a table.
   */
  resetForNetwork: (networkKey: string) => void
  /** Turn one filter off, by its key in `FILTERS`. */
  takeOff: (filterKey: string) => void
  setQuery: (query: string) => void
  setSearchPastFilters: (on: boolean) => void
  setScope: (scope: Scope) => void
  /** Choose what the centre shows; the selection stays as it is. */
  choose: (chosen: Chosen) => void
  setRows: (rows: readonly FilterRow[]) => void
  setGroup: (group: string | null) => void
  setSort: (sort: Sort | null) => void
  setClicked: (clicked: Clicked | null) => void
  setRightTab: (tab: RightTab) => void
  /** Hide a pipeline's lines on the map, or show them again. */
  toggleHidden: (pipelineId: string) => void
  /** Bring the pipelines into the list, where the switch leaves them out. */
  showPipelines: () => void
  /** Select exactly these sections; none clears the selection. */
  select: (sectionIds: readonly string[]) => void
  /** Select a pipeline as a whole: these are its sections. */
  selectPipeline: (pipelineId: string, sectionIds: readonly string[]) => void
  /** Add these sections to what is selected. */
  addToSelection: (sectionIds: readonly string[]) => void
  /** All of these selected: take them off. Otherwise add them. */
  toggleSelected: (sectionIds: readonly string[]) => void
  /** Select exactly this one section and open it. */
  selectSection: (sectionId: string) => void
  /**
   * Open a section to read it, ticked or not, without changing the selection.
   * The map marks it as the one being read.
   */
  focusSection: (sectionId: string) => void
  /** Choose a claim. `keep` leaves a selection of several sections as it is. */
  selectAttribute: (
    sectionId: string,
    attribute: string,
    keep?: boolean
  ) => void
  /** Put the claim detail away; the section stays open. */
  closeAttribute: () => void
  toggleExpanded: (sectionId: string) => void
  /**
   * Step the selection back: from some sections to their whole pipelines
   * (`wholeIds`: every section of the pipelines touched), then to nothing.
   */
  stepBack: (wholeIds: readonly string[]) => void
  setTool: (tool: MapTool) => void
  setView: (view: Bounds) => void
  /** `follow` also moves the "in view" list to the new place. */
  requestFit: (bounds: Bounds | null, follow?: boolean) => void
  attachToAgent: (items: AgentAttachment[]) => void
  /**
   * Make the question's attachments what is selected: while the Agent is
   * open, the selection is what a question is about.
   */
  attachSelection: (items: AgentAttachment[]) => void
  /** The last hand-over the message box took the cursor for. */
  agentAskFocused: number
  agentAskTaken: () => void
  /** Put the "Ask the Agent" bar away for the selection as it is now. */
  dismissAgentBar: () => void
  /** Open the Agent's inbox, where what a tool proposed is decided. */
  openInbox: () => void
  pointAt: (sectionId: string | null) => void
  /** Light these sections on the map, or none (null). Looking only. */
  pointAtMany: (sectionIds: readonly string[] | null) => void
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
    /** What the left list chose, the grouping, the pipelines hidden. */
    look?: Partial<Pick<StudioState, "chosen" | "group" | "hiddenPipelines">>
    fit?: Bounds | null
    /** The person asked to go there: the list may follow the map. */
    follow?: boolean
  }) => void
  /** Keep what this visit made of a view change. */
  sayView: (id: string, said: ViewSaid) => void
  /** Put the view back as it was before the chat's last change. */
  undoChatView: () => void
  /**
   * Attach, and ask the chat to take the cursor. With `words` a starter
   * question goes in the message box; the person can change it.
   */
  askAgent: (
    items: AgentAttachment[],
    more?: { refs?: readonly AgentRef[]; words?: string }
  ) => void
  detachFromAgent: (pipelineId: string) => void
  detachRef: (key: string) => void
  /** Keep a sent question in the thread and clear what was attached. */
  sendQuestion: (sent: SentQuestion) => void
  /** Empty the composer after a question went to the Agent service. */
  clearAgentDraft: () => void
  /** Open a change's modal, or close it (null). */
  edit: (editing: Editing | null) => void
  /** The Sections modal's draft: what Save will add and remove. */
  draftSections: (add: readonly string[], remove: readonly string[]) => void
  /** Fold the Sections modal into the bar on the map. */
  startPicking: () => void
  /** Back to the modal: Done keeps the picks, Cancel drops only them. */
  stopPicking: (keep: boolean) => void
  /**
   * A click on the map while picking: a section of the pipeline is marked
   * for removal, or kept; any other is added, or taken off again.
   */
  togglePick: (sectionId: string, member: boolean) => void
  /** Open one fact of a section in place in Details, showing that section. */
  openCitation: (sectionId: string, attribute: string) => void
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

function mergeAttachments(
  had: AgentAttachment[],
  items: AgentAttachment[]
): AgentAttachment[] {
  const next = [...had]
  for (const item of items) {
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

/** The "Ask the Agent" bar shows: something is selected, and not put away. */
export const agentBarShown = (
  s: Pick<StudioState, "selection" | "agentBarDismissed">
): boolean => s.selection.size > 0 && s.selection !== s.agentBarDismissed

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

/** By network, the ids of the pipelines hidden. */
const HIDDEN_HELD = z.record(z.string(), z.array(z.string()))

/** The pipelines this browser last hid in a network. */
function readHidden(network: string): ReadonlySet<string> {
  try {
    const held = HIDDEN_HELD.safeParse(
      JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? "{}")
    )
    return new Set(held.success ? (held.data[network] ?? []) : [])
  } catch {
    return new Set()
  }
}

function writeHidden(network: string, hidden: ReadonlySet<string>) {
  try {
    const held = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? "{}")
    localStorage.setItem(
      HIDDEN_KEY,
      JSON.stringify({ ...held, [network]: [...hidden] })
    )
  } catch {
    // Storage blocked or full: hidden holds for this visit only.
  }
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

function writeLayers(layers: Record<LayerId, boolean>) {
  try {
    localStorage.setItem(LAYERS_KEY, JSON.stringify(layers))
  } catch {
    // Storage blocked or full: the switch holds for this visit only.
  }
}

let nonce = 0

/**
 * The list holds only what is in the map view right now: the person wants
 * it. The status counts never follow the map.
 */
export const listFollowsMap = (s: StudioState) => s.onlyInView

export const useStudio = create<StudioState>((set) => ({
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
  diameters: [],
  states: [],
  layers: readLayers(),
  query: "",
  searchPastFilters: false,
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
  selectedPipelineId: null,
  selection: new Set(),
  agentBarDismissed: null,
  pointedSectionId: null,
  pointedIds: null,
  filtersOpen: false,
  chatView: null,
  viewsSaid: new Map(),
  selectedSectionId: null,
  tool: "select",
  selectedAttribute: null,
  expandedSectionIds: new Set(),
  sectionPicked: 0,
  view: null,
  fit: null,
  agentAttachments: [],
  agentRefs: [],
  agentDraft: null,
  agentAsked: 0,
  inboxAsked: 0,
  agentAskFocused: 0,
  sentQuestions: [],
  openedCitation: null,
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
      networkKey,
    })),
  setStatus: (status) =>
    set((s) => ({ status: s.status === status ? "all" : status })),
  setNeedsDecisionOnly: (needsDecisionOnly) => set({ needsDecisionOnly }),
  setOnlyInView: (onlyInView) => set({ onlyInView }),
  setTableOpen: (tableOpen) => set({ tableOpen }),
  toggleUnknownIn: (attribute) =>
    set((s) => ({
      unknownIn: s.unknownIn.includes(attribute)
        ? s.unknownIn.filter((a) => a !== attribute)
        : [...s.unknownIn, attribute],
    })),
  toggleLayer: (layer) =>
    set((s) => {
      const layers = { ...s.layers, [layer]: !s.layers[layer] }
      writeLayers(layers)
      return { layers }
    }),
  toggleCompany: (company) =>
    set((s) => ({
      companies: s.companies.includes(company)
        ? s.companies.filter((c) => c !== company)
        : [...s.companies, company],
    })),
  setCompanies: (companies) => set({ companies }),
  setBuilt: (builtFrom, builtTo) => set({ builtFrom, builtTo }),
  setAdded: (addedFrom, addedTo) => set({ addedFrom, addedTo }),
  setFirstSeenEditions: (firstSeenEditions) => set({ firstSeenEditions }),
  setLength: (lengthFrom, lengthTo) => set({ lengthFrom, lengthTo }),
  setProposedEnd: (proposedEnd) => set({ proposedEnd }),
  setTracers: (tracers) => set({ tracers }),
  setChangedOnly: (changedOnly) => set({ changedOnly }),
  setDiameters: (diameters) => set({ diameters }),
  setStates: (states) => set({ states }),
  // Every filter behind the filter button, the status among them.
  clearFilters: () => set(ALL_OFF),
  takeOff: (filterKey) =>
    set(FILTERS.find((filter) => filter.key === filterKey)?.off ?? {}),
  // A new search starts inside the filters again.
  setQuery: (query) =>
    set((s) => ({
      query,
      searchPastFilters: query.trim() === "" ? false : s.searchPastFilters,
    })),
  setSearchPastFilters: (searchPastFilters) => set({ searchPastFilters }),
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
    set((s) => {
      const settled = selected(sectionIds)
      const only = settled.selectedSectionId
      // Details reads what was selected: one section, the selection, or,
      // cleared, the left list's choice again.
      const clicked: Clicked | null = only
        ? { kind: "section", id: only }
        : settled.selection.size > 1
          ? { kind: "selection" }
          : null
      // A lone section (a lasso that caught one) opens, as a click does.
      return only
        ? {
            ...settled,
            clicked,
            selectedAttribute: null,
            expandedSectionIds: new Set(s.expandedSectionIds).add(only),
            sectionPicked: s.sectionPicked + 1,
          }
        : { ...settled, clicked, selectedAttribute: null }
    }),
  selectPipeline: (pipelineId, sectionIds) =>
    set({
      ...selected(sectionIds),
      selectedPipelineId: pipelineId,
      selectedAttribute: null,
    }),
  addToSelection: (sectionIds) =>
    set((s) => ({
      ...selected([...s.selection, ...sectionIds]),
      selectedAttribute: null,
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
      return {
        ...settled,
        selectedAttribute:
          settled.selectedSectionId &&
          settled.selectedSectionId === s.selectedSectionId
            ? s.selectedAttribute
            : null,
      }
    }),
  selectSection: (sectionId) =>
    set((s) => ({
      ...selected([sectionId]),
      clicked: { kind: "section", id: sectionId },
      selectedAttribute: null,
      expandedSectionIds: new Set(s.expandedSectionIds).add(sectionId),
      sectionPicked: s.sectionPicked + 1,
    })),
  focusSection: (sectionId) =>
    set((s) => ({
      selectedSectionId: sectionId,
      selectedAttribute: null,
      expandedSectionIds: new Set(s.expandedSectionIds).add(sectionId),
      sectionPicked: s.sectionPicked + 1,
    })),
  selectAttribute: (sectionId, attribute, keep = false) =>
    set((s) => ({
      ...(keep ? { selectedSectionId: sectionId } : selected([sectionId])),
      selectedAttribute: attribute,
      expandedSectionIds: new Set(s.expandedSectionIds).add(sectionId),
      // Choosing a claim in the tree keeps the tree where it is.
      sectionPicked: keep ? s.sectionPicked : s.sectionPicked + 1,
    })),
  closeAttribute: () => set({ selectedAttribute: null }),
  toggleExpanded: (sectionId) =>
    set((s) => {
      const next = new Set(s.expandedSectionIds)
      if (!next.delete(sectionId)) next.add(sectionId)
      return { expandedSectionIds: next }
    }),
  stepBack: (wholeIds) =>
    set((s) => ({
      ...selected(s.selection.size < wholeIds.length ? wholeIds : []),
      selectedAttribute: null,
    })),
  setTool: (tool) => set({ tool }),
  setView: (view) => set({ view }),
  requestFit: (bounds, follow = false) =>
    set(bounds ? { fit: { bounds, nonce: (nonce += 1), follow } } : {}),
  // One attachment per pipeline: adding to a pipeline already attached
  // widens that attachment.
  agentAskTaken: () => set((s) => ({ agentAskFocused: s.agentAsked })),
  dismissAgentBar: () => set((s) => ({ agentBarDismissed: s.selection })),
  openInbox: () => set((s) => ({ inboxAsked: s.inboxAsked + 1 })),
  pointAt: (pointedSectionId) => set({ pointedSectionId }),
  pointAtMany: (pointedIds) => set({ pointedIds }),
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
      const parts = made.map((part) => ({
        ...part,
        before:
          earlier.find((old) => old.name === part.name)?.before ?? part.before,
      }))
      return {
        ...show,
        ...look,
        ...(settled && {
          ...settled,
          selectedAttribute: null,
        }),
        ...(fit && { fit: { bounds: fit, nonce: (nonce += 1), follow } }),
        pointedIds: null,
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
        selectedAttribute: null,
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
  attachToAgent: (items) =>
    set((s) => ({
      agentAttachments: mergeAttachments(s.agentAttachments, items),
    })),
  attachSelection: (items) => set({ agentAttachments: items }),
  askAgent: (items, more = {}) =>
    set((s) => ({
      agentAttachments: mergeAttachments(s.agentAttachments, items),
      agentRefs: mergeRefs(s.agentRefs, more.refs ?? []),
      agentDraft: more.words ?? null,
      agentAsked: s.agentAsked + 1,
    })),
  detachRef: (key) =>
    set((s) => ({
      agentRefs: s.agentRefs.filter((ref) => refKey(ref) !== key),
    })),
  sendQuestion: (sent) =>
    set((s) => ({
      sentQuestions: [...s.sentQuestions, sent],
      agentAttachments: [],
      agentRefs: [],
      agentDraft: null,
    })),
  clearAgentDraft: () =>
    set({ agentAttachments: [], agentRefs: [], agentDraft: null }),
  edit: (editing) => set({ editing }),
  draftSections: (add, remove) =>
    set((s) =>
      s.editing?.kind === "sections"
        ? { editing: { ...s.editing, add, remove } }
        : {}
    ),
  startPicking: () =>
    set((s) =>
      s.editing?.kind === "sections"
        ? {
            editing: {
              ...s.editing,
              picking: { add: s.editing.add, remove: s.editing.remove },
            },
          }
        : {}
    ),
  stopPicking: (keep) =>
    set((s) => {
      const draft = s.editing
      if (draft?.kind !== "sections" || !draft.picking) return {}
      return {
        editing: keep
          ? { ...draft, picking: null }
          : { ...draft, ...draft.picking, picking: null },
      }
    }),
  togglePick: (sectionId, member) =>
    set((s) => {
      const draft = s.editing
      if (draft?.kind !== "sections" || !draft.picking) return {}
      const flip = (ids: readonly string[]) =>
        ids.includes(sectionId)
          ? ids.filter((id) => id !== sectionId)
          : [...ids, sectionId]
      return {
        editing: member
          ? { ...draft, remove: flip(draft.remove) }
          : { ...draft, add: flip(draft.add) },
      }
    }),
  detachFromAgent: (pipelineId) =>
    set((s) => ({
      agentAttachments: s.agentAttachments.filter(
        (a) => a.pipelineId !== pipelineId
      ),
    })),
  // A fact opens in place in Details, on its section.
  openCitation: (sectionId, attribute) =>
    set({
      openedCitation: { sectionId, attribute },
      clicked: { kind: "section", id: sectionId },
      rightTab: "details",
    }),
  closeCitation: () => set({ openedCitation: null }),
}))

// However they change (the eye, Details, the Agent, an Undo), the hidden
// pipelines are kept for the network they were hidden in.
useStudio.subscribe((now, before) => {
  if (
    now.hiddenPipelines !== before.hiddenPipelines &&
    now.networkKey === before.networkKey
  )
    writeHidden(now.networkKey, now.hiddenPipelines)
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
