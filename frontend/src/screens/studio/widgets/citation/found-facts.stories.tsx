import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { FoundFacts, type FoundFact } from "./found-facts"

const PAGE = {
  name: "Example Gas Journal, p. 41",
  quote: "The Harlow Gas Company will lay the line from Pell Creek to Orrin.",
  url: "https://example.org/journal/page/n41",
}
const OWNER: FoundFact = {
  key: "owner",
  label: "Owner",
  value: "Harlow Gas Company",
  sources: [PAGE],
  ticked: true,
  note: "Goes to Pell Creek line",
}
const SIZE: FoundFact = {
  key: "size",
  label: "Diameter",
  value: "16-inch",
  sources: [PAGE, { name: "Example Trade Weekly", quote: "A 16-inch line." }],
  ticked: false,
}

/**
 * What a search found, on its card (Figma `693:7530`). Invented data.
 */
const meta = {
  title: "Studio/Agent/Citation/FoundFacts",
  component: FoundFacts,
  parameters: { width: "chat" },
  args: { facts: [OWNER, SIZE], onTick: fn() },
} satisfies Meta<typeof FoundFacts>

export default meta
type Story = StoryObj<typeof meta>

/** Facts to accept: each has a tick, and its pages as links to check first. */
export const ToAccept: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await expect(
      canvas.getAllByRole("link", { name: /^Example Gas Journal, p\. 41/ })[0]
    ).toHaveAttribute("href", PAGE.url)
    await expect(canvas.getByText(/No link/)).toBeVisible()
    await userEvent.click(
      canvas.getByRole("checkbox", { name: "Diameter: 16-inch" })
    )
    await expect(args.onTick).toHaveBeenCalledWith("size", true)
  },
}

/** The pages' own words, opened to read before accepting. */
export const QuotesOpen: Story = {
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.queryByText(PAGE.quote)).toBeNull()
    await userEvent.click(
      canvas.getByRole("button", { name: "Show the quotes" })
    )
    await expect(canvas.getAllByText(PAGE.quote)[0]).toBeVisible()
  },
}

/** A lead: no tick, and why it is not sure enough. */
export const Lead: Story = {
  args: {
    facts: [
      {
        ...OWNER,
        ticked: undefined,
        value: "Lead: Harlow Gas Company",
        note: "The quote names none of its towns.",
      },
    ],
  },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("checkbox")).toBeNull()
  },
}

/** After Accept: one accepted, one being saved, one declined. */
export const Decided: Story = {
  args: {
    facts: [
      { ...OWNER, ticked: undefined, state: "accepted" },
      { ...SIZE, ticked: undefined, state: "saving" },
      { ...SIZE, key: "other", ticked: undefined, state: "declined" },
    ],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Saving")).toBeVisible()
    await expect(canvas.getByText("Declined")).toBeVisible()
  },
}
