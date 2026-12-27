import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, waitFor } from "storybook/test"

import { JOURNAL_SOURCE, LEAD, WEB_SOURCE } from "@/test/citation-examples"

import { SourceCard } from "./source-card"

/**
 * One source found (Figma `132:644`): the Agent's proposal. Accept saves the
 * ticked attributes to store, each cited to this page. Invented data.
 */
const meta = {
  title: "Studio/Agent/Citation/SourceCard",
  component: SourceCard,
  parameters: { width: "chat" },
  args: {
    state: "proposed",
    ...WEB_SOURCE,
    onOpen: fn(),
    onAccept: fn(),
    onDecline: fn(),
    onDismiss: fn(),
    onUndo: fn(),
    onHistory: fn(),
    onCompare: fn(),
  },
} satisfies Meta<typeof SourceCard>

export default meta
type Story = StoryObj<typeof meta>

/** From the web, for three attributes; ticking Diameter adds this page as its second source. */
export const FromTheWeb: Story = {
  name: "From the web",
  play: async ({ canvas, userEvent, args }) => {
    await waitFor(() =>
      expect(canvas.getByText("Saves 2, cited to this page")).toBeVisible()
    )
    await userEvent.click(canvas.getByRole("checkbox", { name: "Diameter" }))
    await waitFor(() =>
      expect(
        canvas.getByText("Saves 2, cited to this page; Adds 1 source")
      ).toBeVisible()
    )
    await userEvent.click(
      canvas.getByRole("button", { name: "Checks · 4 of 5 passed" })
    )
    await waitFor(() =>
      expect(canvas.getByText("A second source agrees")).toBeVisible()
    )
    await userEvent.click(canvas.getByRole("button", { name: "Accept 3" }))
    await expect(args.onAccept).toHaveBeenCalledOnce()
  },
}

/** From our journals, for one attribute store already holds: adds a source. */
export const FromOurJournals: Story = {
  name: "From our journals",
  args: { ...JOURNAL_SOURCE, checks: undefined },
  play: async ({ canvas }) => {
    await waitFor(() => expect(canvas.getByText("Adds 1 source")).toBeVisible())
    await expect(canvas.getByRole("button", { name: "Accept" })).toBeEnabled()
  },
}

/** Nothing ticked: Accept is off. */
export const NothingTicked: Story = {
  name: "Nothing ticked",
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("checkbox", { name: "Owner" }))
    await userEvent.click(canvas.getByRole("checkbox", { name: "Built" }))
    await expect(canvas.getByRole("button", { name: "Accept" })).toBeDisabled()
  },
}

/** A lead below the cut-off: read, never accepted. Search from this is not decided. */
export const Lead: Story = {
  name: "Lead (Search from this not decided)",
  args: { state: "lead", ...LEAD, checks: undefined, onSearchFrom: fn() },
  play: async ({ canvas }) => {
    await waitFor(() => expect(canvas.getByText("0.41")).toBeVisible())
    await expect(canvas.queryByRole("button", { name: /Accept/ })).toBeNull()
    await expect(canvas.queryByRole("checkbox")).toBeNull()
  },
}

/** Accepted: what was saved, what was not ticked, Undo and Show in History. */
export const Accepted: Story = {
  args: { state: "accepted", acceptedAt: "today 14:20" },
  play: async ({ canvas }) => {
    await waitFor(() => expect(canvas.getByText("Cited")).toBeVisible())
    await waitFor(() =>
      expect(
        canvas.getByText("Diameter was not ticked: nothing was added to it.")
      ).toBeVisible()
    )
  },
}

/** Declined: nothing saved. */
export const Declined: Story = {
  args: { state: "declined" },
}

/**
 * Out of date: someone set one value since; Compare before accepting. The
 * card names that attribute, here the second row, not the first.
 */
export const OutOfDate: Story = {
  name: "Out of date",
  args: {
    state: "out of date",
    storeNow: { attribute: "Diameter", value: "20 in" },
  },
  play: async ({ canvas }) => {
    await waitFor(() =>
      expect(canvas.getByText("Diameter now: 20 in")).toBeVisible()
    )
    await waitFor(() =>
      expect(
        canvas.getByText(
          "Someone set the diameter since this was found. Compare before accepting."
        )
      ).toBeVisible()
    )
  },
}
