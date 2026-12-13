import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { SignInScreen } from "./sign-in-screen"

/**
 * The sign-in page (Figma "Signing in", `24:2744`), one story per drawn
 * state. Each state has one button.
 */
const meta = {
  title: "Sign in/SignInScreen",
  component: SignInScreen,
  parameters: { width: "fit", layout: "fullscreen" },
  args: { session: { kind: "signed-out" }, go: fn() },
  decorators: [
    (Story) => (
      <div className="w-320">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SignInScreen>

export default meta
type Story = StoryObj<typeof meta>

/** Signed out (`24:2654`). */
export const SignedOut: Story = {
  name: "Signed out",
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("button")).toHaveLength(1)
  },
}

/** Signing in (`24:2679`): reached by pressing Continue with GitHub. */
export const SigningIn: Story = {
  name: "Signing in",
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Continue with GitHub" })
    )
    await expect(args.go).toHaveBeenCalledOnce()
    await expect(canvas.getByRole("status")).toHaveTextContent("Signing in")
    await expect(canvas.queryByRole("button")).not.toBeInTheDocument()
  },
}

/** Not in a team (`24:2702`): the grey block and Use another account. */
export const NotInATeam: Story = {
  name: "Not in a team",
  args: { session: { kind: "not-in-team", login: "ada-example" } },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByText("ada-example is not in a team that can open Studio.")
    ).toBeVisible()
  },
}

/** GitHub did not answer (`24:2725`). */
export const GitHubDidNotAnswer: Story = {
  name: "GitHub did not answer",
  args: { session: { kind: "signed-out", failure: "github" } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("alert")).toHaveTextContent(
      "GitHub did not answer."
    )
  },
}
