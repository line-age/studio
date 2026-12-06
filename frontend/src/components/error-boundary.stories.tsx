import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { ErrorBoundary } from "./error-boundary"

/** Catches an error below it and shows its fallback instead. Not drawn. */
const meta = {
  title: "Parts/ErrorBoundary",
  component: ErrorBoundary,
  args: {
    fallback: (error: Error) => (
      <p role="alert" className="type-ui-sm text-destructive">
        Couldn't show this part: {error.message}
      </p>
    ),
    children: <p className="type-ui-sm">The part, drawn as usual.</p>,
  },
} satisfies Meta<typeof ErrorBoundary>

export default meta
type Story = StoryObj<typeof meta>

/** Nothing failed: the part shows. */
export const NoError: Story = {
  name: "No error",
  play: async ({ canvas }) => {
    await expect(canvas.getByText("The part, drawn as usual.")).toBeVisible()
  },
}

function Broken(): never {
  throw new Error("the data did not read")
}

/** The part threw while drawing: the fallback shows, with the reason. */
export const Caught: Story = {
  args: { children: <Broken /> },
  beforeEach: () => {
    // The boundary logs what it caught; keep the test's output quiet.
    const error = console.error
    console.error = () => {}
    return () => {
      console.error = error
    }
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("alert")).toHaveTextContent(
      "Couldn't show this part: the data did not read"
    )
  },
}
