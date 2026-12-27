import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen, waitFor, within } from "storybook/test"

import type { AgentAnswerRef, AgentStatement } from "@/data/agent/answer"

import { AgentSources } from "./agent-sources"
import { AgentStatementView } from "./agent-statement"

const SECTION = "11111111-1111-4111-8111-111111111111"
const NEIGHBOUR = "44444444-4444-4444-8444-444444444444"
const NAMES: Record<string, string> = {
  [SECTION]: "Alder to Birch",
  [NEIGHBOUR]: "Birch to Orrin",
}
const name = (id: string) => NAMES[id] ?? null

const claim = (
  id: string,
  source: string,
  more: Partial<AgentAnswerRef> = {}
): AgentAnswerRef => ({
  type: "claim",
  id,
  feature_id: SECTION,
  attribute: "owner",
  status: "accepted",
  label: "Alder to Birch",
  source,
  ...more,
})

const JOURNAL = "Gas journal, March 1931, p. 12"
const WEEKLY = "Pipeline weekly, May 1938, p. 3"
const MAP = "1931 edition"

type Piece = NonNullable<AgentStatement["lines"]>[number]["pieces"][number]
const piece = (
  kind: Piece["kind"],
  text: string,
  sources: number[] = [],
  ref?: number
): Piece => ({ kind, text, sources, ref })
const w = (text: string, ...sources: number[]) => piece("words", text, sources)
const v = (text: string, ...sources: number[]) => piece("value", text, sources)

const answer = (
  refs: AgentAnswerRef[],
  ...lines: (Piece[] | { lead: Piece[] })[]
): AgentStatement => ({
  kind: "answer",
  text: "",
  refs,
  lines: lines.map((line) =>
    Array.isArray(line)
      ? { item: true, pieces: line }
      : { item: false, pieces: line.lead }
  ),
})

const TWO_FACTS = answer(
  [
    claim("c-1", JOURNAL, {
      quote: "Harlow Gas Company has completed the line from Alder to Birch.",
      url: "https://example.org/journal/12",
      role: "states",
    }),
    claim("c-2", WEEKLY, { attribute: "operator" }),
  ],
  { lead: [w("What is recorded:")] },
  [w("Owner: "), v("Harlow Gas Company"), w(", 1931", 0)],
  [w("Operator: "), v("Tolland Gas Company"), w(", 1938", 1)]
)

const meta = {
  title: "Studio/Agent/Chat/Sources",
  component: AgentSources,
  args: {
    statements: [TWO_FACTS],
    name,
    open: fn(),
    children: null,
  },
  parameters: { width: "chat" },
  render: (args) => (
    <div className="flex flex-col gap-3">
      <AgentSources {...args}>
        {args.statements.map((statement, i) => (
          <AgentStatementView
            key={i}
            statement={statement}
            name={args.name}
            open={args.open}
          />
        ))}
      </AgentSources>
    </div>
  ),
} satisfies Meta<typeof AgentSources>

export default meta
type Story = StoryObj<typeof meta>

export const OneFact: Story = {
  name: "One fact",
  args: {
    statements: [
      answer([claim("c-1", JOURNAL)], {
        lead: [v("Harlow Gas Company"), w(" owned it by 1931.", 0)],
      }),
    ],
  },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: `Source 1, ${JOURNAL}` })
    )
    await expect(args.open).toHaveBeenCalledWith(
      expect.objectContaining({ id: "c-1" })
    )
  },
}

export const TwoFacts: Story = { name: "Two facts" }

export const PointedAt: Story = {
  name: "A number pointed at",
  play: async ({ canvas, userEvent }) => {
    await userEvent.hover(
      canvas.getByRole("button", { name: `Source 1, ${JOURNAL}` })
    )
    const quote = await screen.findByText(/has completed the line from Alder/)
    await waitFor(() => expect(quote).toBeVisible())
    await expect(screen.getByText("Cited")).toBeVisible()
    await expect(
      canvas
        .getByRole("button", { name: `1 ${JOURNAL}` })
        .querySelector("[data-pointed]")
    ).not.toBeNull()
  },
}

export const Comparison: Story = {
  name: "A comparison",
  args: {
    statements: [
      answer(
        [
          claim("c-1", MAP, { role: "map_shows", as_of: "1931" }),
          claim("c-2", JOURNAL),
          claim("c-3", WEEKLY, { feature_id: NEIGHBOUR }),
          { type: "feature", id: SECTION, label: "Alder to Birch" },
          { type: "feature", id: NEIGHBOUR, label: "Birch to Orrin" },
        ],
        [w("Same: first shown on the "), v("1931 map", 0)],
        [
          w("Different: owner, "),
          v("Harlow Gas Company", 1),
          w(" for "),
          piece("thing", "Alder to Birch", [], 3),
          w(" and "),
          v("Tolland Gas Company", 2),
          w(" for "),
          piece("thing", "Birch to Orrin", [], 4),
        ],
        [piece("unknown", "Unknown"), w(": operator of both")]
      ),
    ],
  },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Birch to Orrin" })
    )
    await expect(args.open).toHaveBeenCalledWith(
      expect.objectContaining({ id: NEIGHBOUR })
    )
  },
}

const MANY = answer(
  [
    claim("c-1", MAP),
    claim("c-2", JOURNAL),
    claim("c-3", WEEKLY),
    claim("c-4", "Tolland herald, 1952, p. 2", { status: "candidate" }),
    claim("c-5", "County record, 1960"),
  ],
  { lead: [w("What is recorded:")] },
  [w("Name: "), v("Harlow trunk", 0)],
  [w("Owner: "), v("Harlow Gas Company"), w(", 1931", 1)],
  [w("Operator: "), v("Tolland Gas Company"), w(", 1938", 2)],
  [
    w("Owner: "),
    v("Birch Gas Company"),
    w(", 1952, "),
    piece("proposed", "proposed"),
    w(", not decided yet", 3),
  ],
  [w("Operator: "), v("Birch Gas Company"), w(", 1960", 4)]
)

export const MoreThanFour: Story = {
  name: "More than four sources",
  args: { statements: [MANY] },
  play: async ({ canvas, userEvent }) => {
    const list = within(canvas.getByRole("region", { name: "Sources" }))
    await expect(list.getAllByRole("listitem")).toHaveLength(3)
    await userEvent.click(
      canvas.getByRole("button", { name: "2 more sources" })
    )
    await expect(list.getAllByRole("listitem")).toHaveLength(5)
  },
}
