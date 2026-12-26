import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { CitationLine } from "./citation-line"

/** One citation of a claim, in History (Figma `8:500`). */
const meta = {
  title: "Studio/Details/CitationLine",
  component: CitationLine,
  decorators: [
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
    href: "https://example.org/plains-gas-review/1936",
  },
} satisfies Meta<typeof CitationLine>

export default meta
type Story = StoryObj<typeof meta>

/** A source with a page of its own: its name opens it. */
export const Linked: Story = {
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("link", { name: "Plains Gas Review, 1936" })
    ).toHaveAttribute("href", "https://example.org/plains-gas-review/1936")
  },
}

/** A source with no page: plain words, nothing to press. */
export const NoPage: Story = {
  name: "No page",
  args: {
    number: 1,
    role: "Shown on",
    source: "Trunk gas lines map, 1937",
    where: "grid ref. D-5",
    href: undefined,
  },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("link")).toBeNull()
  },
}
