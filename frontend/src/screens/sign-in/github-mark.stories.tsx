import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { Button } from "@/components/ui/button"

import { GitHubMark } from "./github-mark"

/**
 * GitHub's mark (Figma `icon/github`), for the sign-in buttons only. It is
 * decoration: the button's words name it.
 */
const meta = {
  title: "Sign in/GitHubMark",
  component: GitHubMark,
  parameters: { width: "fit" },
} satisfies Meta<typeof GitHubMark>

export default meta
type Story = StoryObj<typeof meta>

/** White, on the dark button. */
export const OnTheDarkButton: Story = {
  name: "On the dark button",
  render: () => (
    <Button size="lg" className="bg-dark hover:bg-dark-raised">
      <GitHubMark />
      Continue with GitHub
    </Button>
  ),
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", { name: "Continue with GitHub" })
    ).toBeVisible()
  },
}

/** Dark, on the outline button. */
export const OnTheOutlineButton: Story = {
  name: "On the outline button",
  render: () => (
    <Button size="lg" variant="outline">
      <GitHubMark on="light" />
      Use another account
    </Button>
  ),
}
