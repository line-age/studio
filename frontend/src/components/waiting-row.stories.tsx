import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { QuotedWords } from "./quoted-words"
import { WaitingRow } from "./waiting-row"

/**
 * Anything that saves or costs waits here (Figma WaitingRow, `8:892`; saving
 * `15:1485`; out of date `15:1494`). All words are invented.
 */
const meta = {
  title: "Studio/Agent/Cards/WaitingRow",
  component: WaitingRow,
  parameters: { width: "chat" },
  args: {
    title: "Build date: 1946",
    detail: "Annual report, 1949 · p. 12 · how sure 0.85",
    action: "Propose",
    onAction: fn(),
    refuse: "Decline",
    onRefuse: fn(),
  },
} satisfies Meta<typeof WaitingRow>

export default meta
type Story = StoryObj<typeof meta>

/** Waiting: Propose writes it, Decline writes nothing. */
export const Waiting: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Propose" }))
    await expect(args.onAction).toHaveBeenCalledOnce()
    await userEvent.click(canvas.getByRole("button", { name: "Decline" }))
    await expect(args.onRefuse).toHaveBeenCalledOnce()
  },
}

/** A paid search: nothing runs until Search. */
export const PaidSearch: Story = {
  name: "A paid search",
  args: {
    title: "Search the web for Diameter",
    detail: "Paid · about 3 min · 1946 to 1953 · Pell Creek, Orrin",
    action: "Search",
    refuse: "Not now",
  },
}

/** A change you asked for: this row is the confirmation. */
export const Change: Story = {
  name: "A change you asked for",
  args: {
    title: "Make a pipeline from 6 sections",
    detail: "1937 edition · 140 km · Castell to Marrow Ford",
    action: "Approve",
  },
}

/** With its words opened under it. */
export const WithWords: Story = {
  name: "With its words",
  args: {
    title: "Diameter: 18 in",
    detail: "Trade journal, 1953 · p. 88 · how sure 0.85",
    children: (
      <div className="-ml-3">
        <QuotedWords
          quote="an 18-inch line now serves Orrin from Pell Creek"
          source="Trade journal, 1953 · p. 88 · 4 of 5 checks passed"
        />
      </div>
    ),
  },
}

/** Saving: the word in place of both buttons. */
export const Saving: Story = {
  args: { state: "saving", saving: "Proposing" },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("status")).toHaveTextContent("Proposing…")
    await expect(canvas.queryByRole("button")).toBeNull()
  },
}

/** Out of date: it cannot be approved; Look again asks for it again. */
export const OutOfDate: Story = {
  name: "Out of date",
  args: {
    state: "out-of-date",
    title: "Make a pipeline from 6 sections",
    detail: "One of them was added to Wexby loop since.",
    action: "Approve",
    onLookAgain: fn(),
  },
  play: async ({ canvas, userEvent, args }) => {
    await expect(canvas.queryByRole("button", { name: /Approve/ })).toBeNull()
    await userEvent.click(canvas.getByRole("button", { name: "Look again" }))
    await expect(args.onLookAgain).toHaveBeenCalledOnce()
  },
}

/** Failed: why, and Try again sends the same change. */
export const Failed: Story = {
  args: {
    state: "failed",
    title: "Make a pipeline from 6 sections",
    action: "Approve",
    reason: "Couldn't save. Nothing was changed. The network was busy.",
  },
  play: async ({ canvas, userEvent, args }) => {
    await expect(canvas.getByRole("alert")).toHaveTextContent("Couldn't save")
    await userEvent.click(canvas.getByRole("button", { name: "Try again" }))
    await expect(args.onAction).toHaveBeenCalledOnce()
  },
}
