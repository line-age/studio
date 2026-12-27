import type { Meta, StoryObj } from "@storybook/react-vite"

import { MapLine } from "./map-line"

/** How a section is drawn on the map (Figma MapLine, `14:1385`). */
const meta = {
  title: "Studio/Map/MapLine",
  component: MapLine,
  args: { kind: "placed" },
} satisfies Meta<typeof MapLine>

export default meta
type Story = StoryObj<typeof meta>

/** In a pipeline: heavy and solid. */
export const Placed: Story = { name: "In a pipeline" }
/** In no pipeline: thin and solid. */
export const Unplaced: Story = {
  name: "In no pipeline",
  args: { kind: "unplaced" },
}
/** Dotted: a fact about it is Unknown. */
export const Unknown: Story = {
  name: "Unknown stretch",
  args: { kind: "unknown" },
}
/** Purple and dashed: waits for a person. */
export const Proposed: Story = { args: { kind: "proposed" } }
/** Its own look on a blue band, a thin white gap between. */
export const Selected: Story = { args: { kind: "selected" } }
/** A wide pale halo under the line. */
export const Pointed: Story = { name: "Pointed at", args: { kind: "pointed" } }
/** The rest of the network while one set is chosen. */
export const Faint: Story = { args: { kind: "faint" } }
