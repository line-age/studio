import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, waitFor } from "storybook/test"

import type { AgentStep } from "@/data/agent/answer"

import { AgentSteps } from "./agent-steps"

/**
 * What the Agent did for an answer (Figma section 13, the chain of thought):
 * open while it works, folded once done. A search's own lines (up to 40, the
 * Agent's CITE_STEPS) are on the search card; here they are one line that
 * points there (Figma section 32, board A). Invented data.
 */

const reads: AgentStep[] = [
  { text: "Read Alder to Birch", done: true },
  { text: "Read what surrounds Alder to Birch", done: true },
  { text: "Writing the answer", done: true },
  { text: "Checking the answer", done: true },
]

/** Forty lines as a long search sends them, the last one still under way. */
const searching: AgentStep[] = [
  { text: "Search our sources for the owner", done: true },
  ...Array.from({ length: 40 }, (_, i) => ({
    text:
      i % 3 === 0
        ? `searching the web: Alder Birch pipe line ${1929 + (i % 4)} (${(i % 5) + 1} results)`
        : i % 3 === 1
          ? `reading Example Gazette ${1930 + (i % 3)}-0${(i % 9) + 1}-12: Vol 3${i % 4} Iss ${(i % 12) + 1}`
          : `checking a quote on page ${40 + i}`,
    done: i < 39,
    by: "cite" as const,
  })),
]

const meta = {
  title: "Studio/Agent/Chat/Steps",
  component: AgentSteps,
  decorators: [
    (Story) => (
      <div className="w-104">
        <Story />
      </div>
    ),
  ],
  args: { steps: reads, working: false },
} satisfies Meta<typeof AgentSteps>

export default meta
type Story = StoryObj<typeof meta>

/** While it reads: the working line, with the step under way. */
export const Reading: Story = {
  // Token question for Figma: "esc to cancel" is text/off, under AA.
  parameters: { a11y: { test: "todo" } },
  args: {
    steps: [reads[0], { text: "Writing the answer", done: false }],
    working: true,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "Writing the answer"
    )
  },
}

/** Done: folded to a count of what was read; a click opens it. */
export const Done: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: /Read 2 things/ }))
    await expect(canvas.getAllByRole("definition")).toHaveLength(4)
  },
}

/** A long search under way: one working line, counting cite's steps. */
export const Searching: Story = {
  // Token question for Figma: "esc to cancel" is text/off, under AA.
  parameters: { a11y: { test: "todo" } },
  args: { steps: searching, working: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("status")).toHaveTextContent(
      /Searching: \d+ steps so far/
    )
  },
}

/** The search over: folded, saying it searched. */
export const Searched: Story = {
  args: {
    steps: searching.map((step) => ({ ...step, done: true })),
    working: false,
  },
  play: async ({ canvas }) => {
    await waitFor(() =>
      expect(
        canvas.getByRole("button", { name: /Searched our sources/ })
      ).toBeVisible()
    )
  },
}

/** A step that names its tool: the working line is the tool's words and icon. */
export const ToolRunning: Story = {
  // Token question for Figma: "esc to cancel" is text/off, under AA.
  parameters: { a11y: { test: "todo" } },
  args: {
    steps: [
      reads[0],
      { text: "Counting 2 groups", done: false, tool: "count" },
    ],
    working: true,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("status")).toHaveTextContent("Counting")
    await expect(canvas.getByRole("status")).not.toHaveTextContent("2 groups")
  },
}

/** Done, with a tool's step: its row is labelled with the tool's name. */
export const ToolDone: Story = {
  args: {
    steps: [reads[0], { text: "Counted 2 groups", done: true, tool: "count" }],
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: /Read 1 thing/ }))
    await waitFor(() => expect(canvas.getByText("Count")).toBeVisible())
    await waitFor(() =>
      expect(canvas.getByText("Counted 2 groups")).toBeVisible()
    )
  },
}

/** Two tools asked for at once: the plan, then "Planning 2 steps" (Figma `127:667`). */
export const Planning: Story = {
  // Token question for Figma: "esc to cancel" is text/off, under AA.
  parameters: { a11y: { test: "todo" } },
  args: {
    steps: [
      {
        text: "store",
        done: false,
        phase: "tool",
        tool: "store",
        plan: true,
        waiting: true,
      },
      {
        text: "count",
        done: false,
        phase: "tool",
        tool: "count",
        plan: true,
        waiting: true,
      },
    ],
    working: true,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "Planning 2 steps"
    )
    await expect(canvas.getAllByRole("listitem")).toHaveLength(2)
  },
}

/** Step 2 running: step 1 ticked off and left its line; the working line is last. */
export const PlanStepTwo: Story = {
  name: "Plan, step 2 running",
  // Token question for Figma: "esc to cancel" is text/off, under AA.
  parameters: { a11y: { test: "todo" } },
  args: {
    steps: [
      { text: "store", done: true, phase: "tool", tool: "store", plan: true },
      { text: "count", done: false, phase: "tool", tool: "count", plan: true },
    ],
    working: true,
  },
  play: async ({ canvas }) => {
    await waitFor(() => expect(canvas.getByText("1 of 2 done")).toBeVisible())
    await waitFor(() =>
      expect(canvas.getByText("Read the records")).toBeVisible()
    )
    await expect(canvas.getByRole("status")).toHaveTextContent("Counting")
  },
}

/** A tool that failed: the red cross, and that nothing was changed. */
export const ToolFailed: Story = {
  // Token question for Figma: "esc to cancel" is text/off, under AA.
  parameters: { a11y: { test: "todo" } },
  args: {
    steps: [
      { text: "store", done: true, phase: "tool", tool: "store", failed: true },
      { text: "Reading the result", done: false, phase: "reading" },
    ],
    working: true,
  },
  play: async ({ canvas }) => {
    await waitFor(() =>
      expect(
        canvas.getByText("Couldn't read the records. Nothing was changed.")
      ).toBeVisible()
    )
  },
}

/** The answer came: the plan stays above it, folded as "2 steps, done" (Figma `127:667`). */
export const PlanDone: Story = {
  name: "Plan, done",
  args: {
    steps: [
      { text: "store", done: true, phase: "tool", tool: "store", plan: true },
      { text: "count", done: true, phase: "tool", tool: "count", plan: true },
      { text: "Checking the answer", done: true },
    ],
    working: false,
  },
  play: async ({ canvas, userEvent }) => {
    const fold = canvas.getByRole("button", { name: /2 steps, done/ })
    await expect(fold).toHaveAttribute("aria-expanded", "false")
    await userEvent.click(fold)
    await expect(canvas.getAllByRole("listitem")).toHaveLength(2)
  },
}
