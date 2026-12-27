import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { PersonAvatar } from "./person-avatar"

/** Who is using Studio, as a circle (Figma `Avatar`, `4:73`). */
const meta = {
  title: "Studio/Top bar/PersonAvatar",
  component: PersonAvatar,
  parameters: { width: "fit" },
  args: { name: "Ada Example" },
  decorators: [
    (Story) => (
      <div className="w-max bg-topbar p-1.5">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PersonAvatar>

export default meta
type Story = StoryObj<typeof meta>

/** Initials, at the top bar's size. */
export const Initials: Story = {
  play: async ({ canvasElement }) => {
    await expect(
      canvasElement.querySelector("[data-initials]")
    ).toHaveAttribute("data-initials", "AE")
  },
}

/** The same person in the account menu. */
export const InTheMenu: Story = {
  name: "In the menu",
  args: { size: "default" },
}

/** A picture that does not load leaves the initials. */
export const PictureFailed: Story = {
  name: "Picture failed",
  args: { picture: "/no-such-picture.png" },
  play: async ({ canvasElement }) => {
    await expect(
      canvasElement.querySelector("[data-initials]")
    ).toHaveAttribute("data-initials", "AE")
  },
}

/** A GitHub name of one word gives one letter. */
export const OneWord: Story = {
  name: "One word",
  args: { name: "ada" },
}
