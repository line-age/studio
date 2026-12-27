import type { Meta, StoryObj } from "@storybook/react-vite"

import { QuotedWords } from "./quoted-words"

/** A source's own words (Figma QuotedWords, `15:1478`). Invented words. */
const meta = {
  title: "Studio/Agent/Chat/QuotedWords",
  component: QuotedWords,
  parameters: { width: "chat" },
} satisfies Meta<typeof QuotedWords>

export default meta
type Story = StoryObj<typeof meta>

/** A lead: shown, never proposed. */
export const Lead: Story = {
  args: {
    quote:
      "the Orrin extension, of twenty-inch pipe, is expected to be laid next season",
    source: "Trade journal, 1952 · p. 31 · how sure 0.41",
  },
}
