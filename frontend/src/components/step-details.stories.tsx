import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { StepDetails } from "./step-details"

/** What a done line opens to (Figma StepDetails, `15:1474`). Invented words. */
const meta = {
  title: "Studio/Agent/Chat/StepDetails",
  component: StepDetails,
  parameters: { width: "chat" },
} satisfies Meta<typeof StepDetails>

export default meta
type Story = StoryObj<typeof meta>

/** A search: what it was given and found. */
export const Search: Story = {
  args: {
    rows: [
      { label: "Looked for", value: "Diameter" },
      { label: "Years", value: "1946 to 1953" },
      { label: "Towns", value: "Pell Creek, Orrin" },
      { label: "Searched", value: "The web · 5 sources read" },
      { label: "Found", value: "2 findings, 1 lead" },
    ],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Looked for")).toBeVisible()
  },
}

/** What it read. */
export const Read: Story = {
  args: {
    rows: [
      { label: "Section", value: "Pell Creek to Orrin · GS-0413" },
      { label: "Pipeline", value: "Harlow to Dunmere trunk" },
    ],
  },
}
