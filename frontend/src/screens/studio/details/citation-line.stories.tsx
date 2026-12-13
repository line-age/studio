import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { controlled } from "@/test/controlled"

import { CitationLine } from "./citation-line"

/** One citation of a claim, in a fact opened in Details (Figma `8:500`). */
const meta = {
  title: "Studio/Details/CitationLine",
  component: CitationLine,
  decorators: [
    controlled<React.ComponentProps<typeof CitationLine>>("onToggle", (c) => ({
      open: !c.open,
    })),
    (Story) => (
      <ol className="w-65 rounded-lg bg-band p-1.75">
        <Story />
      </ol>
    ),
  ],
  args: {
    number: 2,
    role: "States",
    source: "Plains Gas Review, 1936",
    where: "p. 214",
    quote: "a 12-inch line from Marsh Fork to Calder was completed",
    onToggle: fn(),
  },
} satisfies Meta<typeof CitationLine>

export default meta
type Story = StoryObj<typeof meta>

/** Folded: the number, what it does, the source and where in it. */
export const Folded: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.queryByText(/completed/)).toBeNull()
  },
}

/** Clicked: its quoted words show under it. */
export const Open: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: /Plains Gas/ }))
    await expect(args.onToggle).toHaveBeenCalled()
    await expect(canvas.getByText(/completed/)).toBeVisible()
  },
}

/** A citation with no words of its own: a still line, nothing to open. */
export const NoQuote: Story = {
  name: "No quote",
  args: {
    number: 1,
    role: "Shown on",
    source: "Trunk gas lines map, 1937",
    where: "grid ref. D-5",
    quote: undefined,
  },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button")).toBeNull()
  },
}
