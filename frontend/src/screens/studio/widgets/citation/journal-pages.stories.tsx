import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { PAGES } from "@/test/citation-examples"

import { JournalPages } from "./journal-pages"

/**
 * The pages of our journals a search listed, folded under its counts (Figma
 * `132:433`). Invented data.
 */
const meta = {
  title: "Studio/Agent/Citation/JournalPages",
  component: JournalPages,
  parameters: { width: "chat" },
  args: { pages: PAGES },
} satisfies Meta<typeof JournalPages>

export default meta
type Story = StoryObj<typeof meta>

/** Folded: the button says how many there are. */
export const Folded: Story = {}

/** Open: each page with its best words, the opened ones marked. */
export const Open: Story = {
  play: async ({ canvas, userEvent }) => {
    const button = canvas.getByRole("button", { name: "Show the 2 pages" })
    await userEvent.click(button)
    await expect(button).toHaveAccessibleName("Hide the 2 pages")
    await expect(canvas.getAllByRole("link")).toHaveLength(2)
  },
}

/** One page. A match is bold at its place, counted in characters. */
export const OnePage: Story = {
  name: "One page",
  args: {
    pages: [
      {
        ...PAGES[1],
        snippets: [{ text: "𝐀 line to Orrin", spans: [[10, 15]] }],
      },
    ],
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Show the page" }))
    await expect((await canvas.findByText("Orrin")).tagName).toBe("STRONG")
  },
}
