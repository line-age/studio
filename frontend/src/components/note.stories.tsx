import type { Meta, StoryObj } from "@storybook/react-vite"

import { Note } from "./note"

/** A numbered note from the Agent (Figma `Note`, `81:373`). Off the screen for now. */
const meta = {
  title: "Studio/Agent/Cards/Note",
  component: Note,
  args: {
    number: 2,
    children: "The 1937 edition letters a diameter along this section.",
  },
  parameters: { width: "panel-right" },
} satisfies Meta<typeof Note>

export default meta
type Story = StoryObj<typeof meta>

/** What was found, with no passage quoted. */
export const Default: Story = {}

/** With the passage in the source's own words and where it is. */
export const WithQuote: Story = {
  name: "With quote",
  args: { quote: '"12 IN."  1937 edition, grid ref. F-7' },
}

/** A long note wraps; the pin stays at the top. */
export const LongText: Story = {
  name: "Long text",
  args: {
    children:
      "Two editions disagree on where this section ends: the 1937 edition stops it at the river crossing, while the 1947 edition carries it on to the compressor station east of town.",
    quote: '"TO HARLOW STA."  1947 edition, grid ref. C-2',
  },
}
