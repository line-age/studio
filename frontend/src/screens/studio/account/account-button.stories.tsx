import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { AccountButton } from "./account-button"

/** Who is using Studio, at the right end of the dark top bar (Figma `Avatar`, `4:73`). */
const meta = {
  title: "Studio/Top bar/AccountButton",
  component: AccountButton,
  parameters: { width: "fit" },
  args: { name: "Ada Example" },
  // It only ever sits on the top bar.
  decorators: [
    (Story) => (
      <div className="w-max bg-topbar p-1.5">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof AccountButton>

export default meta
type Story = StoryObj<typeof meta>

/** Someone signed in with GitHub: their initials, named for a screen reader. */
export const Person: Story = {
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", { name: "Account: Ada Example" })
    ).toBeVisible()
  },
}

/** Local developer, where there is no sign-in. */
export const Local: Story = { args: { name: "Local developer" } }

/** The invented person of the sample. */
export const Sample: Story = { args: { name: "Sample person" } }
