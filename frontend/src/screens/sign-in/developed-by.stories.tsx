import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { DevelopedBy, TIGHT_LINE_URL } from "./developed-by"

/** The credit at the bottom left of the sign-in page (Figma `DevelopedBy`, `31:783`). */
const meta = {
  title: "Sign in/DevelopedBy",
  component: DevelopedBy,
} satisfies Meta<typeof DevelopedBy>

export default meta
type Story = StoryObj<typeof meta>

/** The logo leads to Tight Line's site, in a new tab. */
export const Default: Story = {
  play: async ({ canvas }) => {
    const link = canvas.getByRole("link", { name: /Tight Line/ })
    await expect(link).toHaveAttribute("href", TIGHT_LINE_URL)
    await expect(link).toHaveAttribute("target", "_blank")
  },
}
