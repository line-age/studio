import type { Meta, StoryObj } from "@storybook/react-vite"
import { Suspense, useState } from "react"
import { expect } from "storybook/test"

import { parseNetwork, type Pipeline } from "@/data/schema"
import { testNetwork } from "@/test/network"

import { LeftPanelContext } from "../left-panel-context"
import { StudioDataProvider } from "../studio-data"
import { PipelineClaims } from "./pipeline-claims"

/** North line of the test network: its owner changed in 1936. */
const northLine = testNetwork().pipelines.find((p) => p.id === "p-1")!

/** An invented pipeline with the given claims, read as Studio reads one. */
const pipelineWith = (claims: unknown[]): Pipeline =>
  parseNetwork({
    version: 1,
    name: "Story network",
    editions: [{ id: "ed-1931", year: 1931, label: "1931 edition" }],
    pipelines: [{ id: "p-9", code: "P-009", name: "Calder line", claims }],
    sections: [],
  }).pipelines[0]

const cited = (attribute: string, value: string, valid?: string) => ({
  attribute,
  value,
  ...(valid ? { valid } : {}),
  citations: [{ source: "Invented Gas Review, 1931", role: "states" }],
})

/**
 * What is claimed about a pipeline as a whole, apart from its sections (Figma
 * section 11, `223:9257`): one row each for name, owner and operator, one per
 * period. A contradicting pair gets the warning mark. Shown as the list opens
 * a pipeline's row.
 */
const meta = {
  title: "Studio/List/PipelineClaims",
  component: PipelineClaims,
  args: { pipeline: northLine },
  decorators: [
    (Story) => (
      <div role="group" aria-label="Claims about the pipeline">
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
} satisfies Meta<typeof PipelineClaims>

export default meta
type Story = StoryObj<typeof meta>

/** An owner that changed is two rows, each with its period; no mark. */
export const OwnerChanged: Story = {
  name: "Owner changed",
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.queryAllByRole("img")).toHaveLength(0)
    await expect(canvasElement).toHaveTextContent("Alder Gas Co.")
    await expect(canvasElement).toHaveTextContent("Yew Fuel Co.")
  },
}

/** Name, owner and operator, one each. */
export const NameOwnerOperator: Story = {
  name: "Name, owner and operator",
  args: {
    pipeline: pipelineWith([
      cited("Name", "Calder line"),
      cited("Owner", "Calder Gas Co."),
      cited("Operator", "Calder Pipe Co."),
    ]),
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement).toHaveTextContent("Calder Pipe Co.")
  },
}

/**
 * Two names in the same years contradict: both rows are marked. (Owners
 * never do: a pipeline may have several at once.)
 */
export const Contradicting: Story = {
  args: {
    pipeline: pipelineWith([
      cited("Name", "Calder line", "1929/1935"),
      cited("Name", "Dale trunk line", "1931/1940"),
    ]),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("img")).toHaveLength(2)
  },
}
