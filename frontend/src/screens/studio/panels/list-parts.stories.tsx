import type { Meta, StoryObj } from "@storybook/react-vite"
import { Suspense, useState } from "react"
import { expect, fn } from "storybook/test"

import type { SearchHit } from "@/data/derive"
import { testNetwork } from "@/test/network"

import { LeftPanelContext } from "../left-panel-context"
import { StudioDataProvider } from "../studio-data"
import { FoundSections } from "./list-parts"

/** A section a search found, by name or by a value. */
const found = (
  n: number,
  reason: string | null = null
): SearchHit["sections"][number] => ({
  sectionId: `s-${n}`,
  name: `Birch to Cedar ${n}`,
  code: `S-01${40 + n}`,
  reason,
})

/**
 * The sections a search found under one row of the list, each a way straight
 * in; at most six, then a count. Its "Empty list" is `Studio/List/EmptyList`.
 */
const meta = {
  title: "Studio/List/FoundSections",
  component: FoundSections,
  args: {
    pipelineId: "p-1",
    found: [found(1), found(2, "Owner: Alder Gas Co.")],
    open: fn(),
  },
  decorators: [
    (Story) => (
      <div role="tree" aria-label="Pipelines">
        <Story />
      </div>
    ),
    // Each row has the Agent's right-click menu, which needs the screen.
    function InStudio(Story) {
      const [loaded] = useState(() => Promise.resolve(testNetwork()))
      return (
        <Suspense fallback={null}>
          <StudioDataProvider network={loaded} source="fixture">
            <LeftPanelContext
              value={{
                panel: "pipelines",
                open: true,
                openPanel: () => {},
                togglePanel: () => {},
                toggleOpen: () => {},
                shown: true,
                rightShown: true,
                keep: () => {},
              }}
            >
              <Story />
            </LeftPanelContext>
          </StudioDataProvider>
        </Suspense>
      )
    },
  ],
} satisfies Meta<typeof FoundSections>

export default meta
type Story = StoryObj<typeof meta>

/** Two found: one by its name, one by its owner, which it says. */
export const Two: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("treeitem")).toHaveLength(2)
    await expect(canvas.getByText("Owner: Alder Gas Co.")).toBeVisible()
  },
}

/** A section with no name goes by its code alone. */
export const NoName: Story = {
  name: "No name",
  args: {
    found: [{ sectionId: "s-4", name: "S-0150", code: null, reason: null }],
  },
}

/** More than six: six rows, then how many more. */
export const Many: Story = {
  args: { found: Array.from({ length: 9 }, (_, i) => found(i + 1)) },
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("treeitem")).toHaveLength(6)
    await expect(canvas.getByText("and 3 more sections")).toBeVisible()
  },
}

/** A click or Enter opens that section. */
export const Open: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByText("Birch to Cedar 1"))
    await expect(args.open).toHaveBeenCalledWith("s-1")
  },
}
