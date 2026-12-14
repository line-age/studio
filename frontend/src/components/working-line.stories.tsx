import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { WorkingLine } from "./working-line"

/**
 * The Agent at work (Figma "Agent: working states", `127:248`): one story per
 * state the line can be in. "esc to cancel" is in text/off, `#B6C6D6` on
 * white, under AA: a token question for the owner.
 */
const meta = {
  title: "Agent/WorkingLine",
  component: WorkingLine,
  parameters: { width: "chat", a11y: { test: "todo" } },
  args: { words: "Reading the section and its pipeline" },
} satisfies Meta<typeof WorkingLine>

export default meta
type Story = StoryObj<typeof meta>

/** Thinking: no tool is chosen yet, so no tool icon. */
export const Reading: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.queryByTestId("tool-icon")).toBeNull()
  },
}

/** A search, with Esc or a press to stop it. */
export const Searching: Story = {
  args: {
    searching: true,
    words: "Searching the web · source 3 of 5",
    onStop: fn(),
    stopLabel: "Stop the search",
  },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Stop the search" })
    )
    await expect(args.onStop).toHaveBeenCalledOnce()
  },
}

/** A tool running: its icon after the mark, its words with a count (Figma `127:248`). */
export const UsingATool: Story = {
  name: "Using a tool",
  args: { icon: "chart", words: "Counting km per state · 4 of 6 editions" },
  play: async ({ canvas }) => {
    await expect(canvas.getByTestId("tool-icon")).toBeInTheDocument()
  },
}

/** Thinking: the question was just sent, no tool chosen yet. */
export const Thinking: Story = {
  args: { words: "Thinking", onStop: fn() },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("status")).toHaveTextContent("esc to cancel")
    await expect(canvas.queryByTestId("tool-icon")).toBeNull()
  },
}

/** Past 8 s of thinking. */
export const StillThinking: Story = {
  name: "Still thinking",
  args: { words: "Still thinking", onStop: fn() },
}

/** More than one tool asked for: the plan shows above the line. */
export const Planning: Story = {
  args: { words: "Planning 3 steps", onStop: fn() },
}

/** Back from a tool, drawn only once it has lasted 400 ms. */
export const ReadingTheResult: Story = {
  name: "Reading the result",
  args: { words: "Reading the result", onStop: fn() },
}
