import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { Button } from "@/components/ui/button"

import { GitHubMark } from "./github-mark"

/**
 * GitHub's mark (Figma `icon/github`, `425:15690`), for the Sign in with
 * GitHub button only. It is decoration: the button's words name it.
 */
const meta = {
  title: "Sign in/GitHubMark",
  component: GitHubMark,
  parameters: { width: "fit" },
} satisfies Meta<typeof GitHubMark>

export default meta
type Story = StoryObj<typeof meta>

/** As the button holds it, before its words. */
export const InTheButton: Story = {
  name: "In the button",
  render: () => (
    <Button size="lg">
      <GitHubMark />
      Sign in with GitHub
    </Button>
  ),
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", { name: "Sign in with GitHub" })
    ).toBeVisible()
  },
}
