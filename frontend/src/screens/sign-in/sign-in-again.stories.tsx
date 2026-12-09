import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen } from "storybook/test"

import { SignInAgain } from "./sign-in-again"

/**
 * Over the open screen when the sign-in ended (Figma `425:15755`). It cannot
 * be dismissed; signing in again comes back to the same view.
 */
const meta = {
  title: "Sign in/SignInAgain",
  component: SignInAgain,
  args: { open: true, go: fn() },
} satisfies Meta<typeof SignInAgain>

export default meta
type Story = StoryObj<typeof meta>

/** The sign-in ended: the window over the screen. */
export const Open: Story = {
  play: async () => {
    await expect(
      await screen.findByRole("dialog", { name: "Sign in again" })
    ).toBeVisible()
  },
}

/** Escape does not close it: nothing works until the person signs in. */
export const NotDismissed: Story = {
  name: "Escape does not close it",
  play: async ({ userEvent }) => {
    await screen.findByRole("dialog", { name: "Sign in again" })
    await userEvent.keyboard("{Escape}")
    await expect(screen.getByRole("dialog")).toBeVisible()
  },
}

/** The button leaves for GitHub's sign-in, keeping the view. */
export const SignIn: Story = {
  name: "Sign in",
  play: async ({ userEvent, args }) => {
    await userEvent.click(
      await screen.findByRole("button", { name: "Sign in with GitHub" })
    )
    await expect(args.go).toHaveBeenCalledWith(
      expect.stringMatching(/^\/auth\/login\?next=/)
    )
  },
}
