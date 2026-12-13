import type { Meta, StoryObj } from "@storybook/react-vite"

import { Button } from "@/components/ui/button"

import { SignInCard } from "./sign-in-card"
import { SignInMessage } from "./sign-in-message"

/** The form every sign-in state is drawn in (Figma "Signing in", `24:2744`). */
const meta = {
  title: "Sign in/SignInCard",
  component: SignInCard,
  parameters: { width: "fit" },
  args: {
    heading: "Sign in to Lineage Studio",
    description:
      "Review traced pipelines, attach cited facts and decide on what the Agent proposes.",
    children: <Button size="lg">Continue with GitHub</Button>,
  },
} satisfies Meta<typeof SignInCard>

export default meta
type Story = StoryObj<typeof meta>

/** On the sign-in page: a heading, a line, the button. */
export const OnThePage: Story = { name: "On the page" }

/** With a refusal in its grey block. */
export const WithAMessage: Story = {
  name: "With a message",
  args: {
    children: (
      <>
        <SignInMessage title="GitHub did not answer." alert>
          You are not signed in. Nothing was changed.
        </SignInMessage>
        <Button size="lg" className="self-start">
          Try again
        </Button>
      </>
    ),
  },
}

/** Over the open screen ("Sign in again"): bordered, with a shadow. */
export const OverTheScreen: Story = {
  name: "Over the screen",
  args: {
    heading: "Sign in again",
    description: "Your sign-in ended. What is on the screen stays as it is.",
    className: "w-95 rounded-xl border border-border bg-card p-6 shadow-panel",
  },
}
