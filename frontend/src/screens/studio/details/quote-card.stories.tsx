import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { QuoteCard } from "./quote-card"

/** One source of a claim, in a fact opened in Details (Figma `387:3378`). */
const meta = {
  title: "Studio/Details/QuoteCard",
  component: QuoteCard,
  decorators: [
    (Story) => (
      <ol className="w-70 rounded-lg bg-band p-2.5">
        <Story />
      </ol>
    ),
  ],
  args: {
    quote: "a 12-inch line from Marsh Fork to Calder was completed",
    source: "Plains Gas Review, 1936",
    where: "p. 214",
  },
} satisfies Meta<typeof QuoteCard>

export default meta
type Story = StoryObj<typeof meta>

/** A text: its words, then the source and the page. */
export const Text: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/a 12-inch line/)).toBeVisible()
    await expect(canvas.getByText("Plains Gas Review, 1936")).toBeVisible()
    await expect(canvas.getByText("p. 214")).toBeVisible()
  },
}

/** A map that does not show the line: "Not on" says so. */
export const NotOnAMap: Story = {
  name: "Not on a map",
  args: {
    quote: undefined,
    role: "Not on",
    source: "Trunk gas lines map, 1931",
    where: "grid ref. D-5",
    map: true,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("listitem")).toHaveTextContent(
      "Not on Trunk gas lines map, 1931"
    )
  },
}

/** Words already in quote marks are not quoted twice. */
export const AlreadyQuoted: Story = {
  name: "Already quoted",
  args: { quote: '"12 IN."' },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("“12 IN.”")).toBeVisible()
  },
}

/** Quote marks inside the words stay. */
export const QuotesInside: Story = {
  name: "Quotes inside",
  args: { quote: '"Alder" and "Birch"' },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('“"Alder" and "Birch"”')).toBeVisible()
  },
}

/** A long title and a long place: both wrap inside the card. */
export const Long: Story = {
  args: {
    source:
      "Annual report of the Calder Valley Gas Company to its shareholders, 1938",
    where: "Appendix B, table 14, second column",
  },
}
