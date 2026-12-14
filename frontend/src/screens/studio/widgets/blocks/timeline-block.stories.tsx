import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import type { WidgetBlock } from "@/data/agent/widget-spec"

import { FACT_HISTORY } from "@/test/widget-examples"
import { TimelineBlock } from "./timeline-block"

const block = FACT_HISTORY.blocks[0] as Extract<
  WidgetBlock,
  { kind: "timeline" }
>

/** Who changed a fact, newest first, and what holds now. Inside a widget's body; invented data. */
const meta = {
  title: "Studio/Agent/Widgets/Blocks/Timeline",
  component: TimelineBlock,
  parameters: { width: "chat" },
  args: { block },
} satisfies Meta<typeof TimelineBlock>

export default meta
type Story = StoryObj<typeof meta>

/** As the redesign file draws it. */
export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Holds now")).toBeVisible()
  },
}

/** Nothing holds: the orange word, and no status beside it. */
export const HoldsUnknown: Story = {
  name: "Holds Unknown",
  args: { block: { ...block, holds: { value: null, cited: false } } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Unknown")).toBeVisible()
    await expect(canvas.queryByText("Cited")).toBeNull()
  },
}

/** What holds is only proposed: said with its word. */
export const HoldsProposed: Story = {
  name: "Holds a proposal",
  args: {
    block: { ...block, holds: { value: "Harlow Gas Company", cited: false } },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Proposed")).toBeVisible()
  },
}

/** No line for what holds when the tool sends none. */
export const NoHolds: Story = {
  name: "No holds line",
  args: { block: { ...block, holds: undefined } },
  play: async ({ canvas }) => {
    await expect(canvas.queryByText("Holds now")).toBeNull()
  },
}

/**
 * The Agent sent when each change was made: said in the reader's own day and
 * time, "Today" and "Yesterday" first, then a date.
 */
export const InTheReadersDay: Story = {
  name: "In the reader's day",
  args: {
    now: new Date(2026, 11, 14, 18, 0),
    block: {
      ...block,
      entries: [
        {
          ...block.entries[0],
          when: "14 Dec 2026",
          at: new Date(2026, 11, 14, 14, 20).toISOString(),
        },
        {
          ...block.entries[1],
          when: "13 Dec 2026",
          at: new Date(2026, 11, 13, 16, 5).toISOString(),
        },
        {
          ...block.entries[2],
          when: "3 Dec 2026",
          at: new Date(2026, 11, 3, 9, 12).toISOString(),
        },
      ],
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Today 14:20")).toBeVisible()
    await expect(canvas.getByText("Yesterday 16:05")).toBeVisible()
    await expect(canvas.getByText("3 Dec 2026 09:12")).toBeVisible()
  },
}

/** A time that does not read as one: the Agent's own words are said. */
export const TimeNotReadable: Story = {
  name: "Time not readable",
  args: {
    block: {
      ...block,
      entries: [{ ...block.entries[0], when: "14 Dec 2026", at: "sometime" }],
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("14 Dec 2026")).toBeVisible()
  },
}
