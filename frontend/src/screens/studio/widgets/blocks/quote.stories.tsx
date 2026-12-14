import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { Quote } from "./quote"

/** A source's words on a thin rule, the part that matched in bold. Invented. */
const meta = {
  title: "Studio/Agent/Widgets/Blocks/Quote",
  component: Quote,
  parameters: { width: "chat" },
  args: {
    source: "Trade journal",
    date: "12 June 1930",
    page: "p. 41",
    words:
      "...the line from Pell Creek to Orrin will be laid by the Harlow Gas Company this summer...",
    match: "Harlow Gas Company",
  },
} satisfies Meta<typeof Quote>

export default meta
type Story = StoryObj<typeof meta>

/** The match in bold. */
export const WithMatch: Story = {
  name: "With a match",
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Harlow Gas Company").tagName).toBe("STRONG")
  },
}

/** No match: the words as printed. */
export const NoMatch: Story = {
  name: "No match",
  args: { match: undefined },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("strong")).toBeNull()
  },
}
