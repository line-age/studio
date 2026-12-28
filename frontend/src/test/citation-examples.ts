import {
  agentFinding,
  type AgentFinding,
  type AgentStatement,
  type JournalPage,
  type JournalQuery,
} from "@/data/agent/answer"
import type { SourceRow } from "@/screens/studio/widgets/citation/accept-words"
import type {
  Given,
  SearchPlace,
} from "@/screens/studio/widgets/citation/search-card"

/*
 * The citation search card and the source cards as the redesign file draws
 * them (`132:433`). Every name, place, page and number is invented.
 */

export const GIVEN: Given[] = [
  {
    label: "Name",
    values: ["Harlow to Dunmere trunk"],
    note: "Pages that name it come first.",
  },
]

export const BEFORE: SearchPlace = {
  note: "Reads up to 6 of the pages that name it or its towns.",
}

/** Pages a search listed: a printed page or none, one snippet or more. */
export const PAGES: JournalPage[] = [
  {
    title: "Example Gas Journal 1948-06-12: Vol 46 Iss 24",
    page: "41",
    url: "https://example.org/details/example-gas-journal-24/page/n43",
    snippets: [
      {
        text: "the Harlow line from Pell Creek to Orrin will be laid this summer",
        spans: [
          [4, 10],
          [21, 31],
          [35, 40],
        ],
      },
      { text: "pipe is strung west of Orrin", spans: [[23, 28]] },
      { text: "a camp near Pell Creek", spans: [[12, 22]] },
    ],
    opened: true,
  },
  {
    title: "Example Pipe Line News 1949-03-03: Vol 21 Iss 5",
    page: null,
    url: "https://example.org/details/example-pipe-line-news-5/page/n9",
    snippets: [
      { text: "crews have moved on to Pell Creek", spans: [[23, 33]] },
    ],
    opened: false,
  },
]

export const RUNNING: SearchPlace = {
  state: "running",
  note: "81 passages · 2 pages listed",
  lines: [
    "Our corpus of the journals: searched, 2 pages listed",
    "Reading Example Gas Journal, p. 41",
    "Reading Example Pipe Line News",
    "Checking a passage that names Harlow Gas Company",
  ],
}

export const DONE: SearchPlace = {
  state: "done",
  note: "81 passages · 2 pages listed · 1 opened",
  pages: PAGES,
}

const WEB_ROWS: SourceRow[] = [
  {
    attribute: "Owner",
    value: "Harlow Gas Company",
    inStore: null,
    confidence: 0.85,
    ticked: true,
  },
  {
    attribute: "Built",
    value: "1949",
    inStore: null,
    confidence: 0.96,
    ticked: true,
  },
  {
    attribute: "Diameter",
    value: "16 in",
    inStore: "16 in",
    confidence: 0.97,
    ticked: false,
  },
]

export const WEB_SOURCE = {
  section: "Pell Creek to Orrin · GS-0413",
  source: "A History of the Harlow Gas Company, 1949",
  where: "The web · p. 88 · listed source 7 of 12",
  words:
    "...the Pell Creek line of the Harlow Gas Company, sixteen inches throughout, was placed in service in the spring of 1949...",
  match: "Harlow Gas Company",
  rows: WEB_ROWS,
  note: "Owner is saved on the pipeline Harlow to Dunmere trunk. Tick Diameter to add this page as its second source.",
  checks: [
    { name: "Names the line", passed: true },
    { name: "Names the owner", passed: true },
    { name: "Fits the years", passed: true },
    { name: "A listed source", passed: true },
    { name: "A second source agrees", passed: false },
  ],
}

export const JOURNAL_SOURCE = {
  section: "Pell Creek to Orrin · GS-0413",
  source: "Trade journal, 12 June 1930",
  where: "Our journals · p. 41",
  words:
    "...the sixteen-inch line from Pell Creek to Orrin will be laid this summer...",
  match: "sixteen-inch",
  rows: [
    {
      attribute: "Diameter",
      value: "16 in",
      inStore: "16 in",
      confidence: 0.82,
      ticked: true,
    },
  ],
  note: "Same value as store: adds this page as a second source.",
}

export const LEAD = {
  section: "Pell Creek to Orrin · GS-0413",
  source: "Trade journal, 3 March 1931",
  where: "Our journals · p. 18",
  words:
    "...Kansas Natural Gas is said to be surveying a line east of Pell Creek...",
  match: "Kansas Natural Gas",
  rows: [
    {
      attribute: "Owner",
      value: "Kansas Natural Gas",
      inStore: null,
      confidence: 0.41,
      ticked: false,
    },
  ],
  note: 'Sixteen years before the line is first drawn; "is said to be".',
}

/** What a search asked our journals: three by code, two by the Agent. */
export const QUERIES: JournalQuery[] = [
  {
    by: "code",
    step: "two_towns",
    together: [["Pell Creek"], ["Orrin"]],
    without: [],
    years: [1947, 1950],
    passages: 3,
    pages: 2,
  },
  {
    by: "code",
    step: "town_and_line",
    together: [
      ["Pell Creek", "Orrin"],
      ["pipe line", "gas line"],
    ],
    without: [],
    years: [1947, 1950],
    passages: 14,
    pages: 8,
  },
  {
    by: "code",
    step: "town_alone",
    together: [["Pell Creek", "Orrin"]],
    without: [],
    years: [1947, 1950],
    passages: 136,
    pages: 60,
  },
  {
    by: "model",
    step: null,
    together: [["Harlow Gas Company"], ["Pell Creek"]],
    without: [],
    years: [1947, 1950],
    passages: 2,
    pages: 1,
  },
  {
    by: "model",
    step: null,
    together: [["Harlow Gas Company", "Harlow Gas Co."]],
    without: ["Texas"],
    years: [1942, 1955],
    passages: 1,
    pages: 1,
  },
]

/** A finding of a search, sure enough to accept unless told otherwise. */
export function foundOn(more: Partial<AgentFinding> = {}): AgentStatement {
  const finding = agentFinding.parse({
    handle: "F1",
    section_id: "s-1",
    attribute: "owner",
    value: "Harlow Gas Company",
    date_words: "in 1950",
    quote: "The Harlow Gas Company will lay the line from Pell Creek to Orrin.",
    source: "Our journals",
    title: "Example Gas Journal",
    page: "41",
    url: "https://example.org/journal/page/n41",
    confidence: 0.65,
    ...more,
  })
  return { kind: "finding", text: "", refs: [], finding }
}

/** A lead: found, but not sure enough to accept. */
export const leadOn = (more: Partial<AgentFinding> = {}) =>
  foundOn({
    lead: true,
    proposable: false,
    confidence: 0.5,
    flags: [
      { flag: "judge_unclear", reason: "the quote names none of its towns." },
    ],
    ...more,
  })
