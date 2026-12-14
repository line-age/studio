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
    label: "Years",
    values: ["1947 to 1950"],
    note: "The last map without the line and the first with it",
  },
  {
    label: "Towns",
    values: ["Pell Creek", "Orrin", "Harlow"],
    note: "Along the line, ticked by you. Also searched as Hartsville",
  },
  {
    label: "Pipeline",
    values: ["Harlow to Dunmere trunk"],
    note: "From store",
  },
]

export const BEFORE: SearchPlace[] = [
  {
    name: "Our journals",
    cost: "Free",
    note: "3 journals, 1920 to 1961, searched by the towns' names",
  },
  {
    name: "The web",
    cost: "Paid",
    note: "12 listed sources, text only. About 3 minutes, at most 40 steps",
  },
]

export const RUNNING: SearchPlace[] = [
  {
    name: "Our journals",
    count: "81 passages",
    note: "Read the 6 best. None names an owner; 2 kept as leads",
  },
  {
    name: "The web",
    count: "source 3 of 12",
    note: "1 source so far",
    lines: [
      "Searched 3 listed sources for Pell Creek",
      "Read a state commission report, 1949",
      "Read a company history, p. 88",
      "Checking a passage that names Harlow Gas Company",
    ],
  },
]

export const DONE: SearchPlace[] = [
  {
    name: "Our journals",
    count: "81 passages",
    note: "6 read. No owner named; 2 leads",
  },
  { name: "The web", count: "12 sources · 3 min 10 s", note: "Done" },
]

export const WEB_ROWS: SourceRow[] = [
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
