import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { SignInMessage } from "./sign-in-message"

/** A refusal on the sign-in form, in a grey block (Figma "notice", `24:2615`). */
const meta = {
  title: "Sign in/SignInMessage",
  component: SignInMessage,
  parameters: { width: "chat" },
  args: {
    title: "ada-example is not in a team that can open Studio.",
    children: "Ask an owner of the project to add you, then sign in again.",
  },
} satisfies Meta<typeof SignInMessage>

export default meta
type Story = StoryObj<typeof meta>

/** Not in a team: said, not alarmed. */
export const NotInATeam: Story = {
  name: "Not in a team",
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("alert")).not.toBeInTheDocument()
  },
}

/** A sign-in that failed, announced to a screen reader. */
export const Failed: Story = {
  args: {
    title: "GitHub did not answer.",
    children: "You are not signed in. Nothing was changed.",
    alert: true,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("alert")).toHaveTextContent(
      "GitHub did not answer."
    )
  },
}
