import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen } from "storybook/test"

import { TopBar } from "./top-bar"

/**
 * The top bar with the network select (Figma section 31, `587:24984`): the
 * network in force is always named, and the menu lists the networks that
 * have sections.
 */
const meta = {
  title: "Studio/Top bar/TopBar",
  component: TopBar,
  // Wider than the panel a part is shown in: the bar spans the screen.
  decorators: [
    (Story) => (
      <div className="w-[640px]">
        <Story />
      </div>
    ),
  ],
  args: {
    networkName: "Calder Valley network",
    networks: {
      current: "gas",
      offered: ["gas", "electric"],
      onPick: fn(),
    },
  },
} satisfies Meta<typeof TopBar>

export default meta
type Story = StoryObj<typeof meta>

const select = (canvas: {
  getByRole: (role: "button", options: { name: RegExp }) => HTMLElement
}) => canvas.getByRole("button", { name: /^Network: / })

/** Closed: it reads the network on screen. */
export const NaturalGas: Story = {
  name: "Natural gas",
  play: async ({ canvas }) => {
    await expect(select(canvas)).toHaveTextContent("Natural gas")
    await expect(select(canvas)).toHaveAccessibleName("Network: Natural gas")
  },
}

/** Open: every network that has sections, the one in force ticked. */
export const Open: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(select(canvas))
    const items = await screen.findAllByRole("menuitemradio")
    await expect(items.map((item) => item.textContent)).toEqual([
      "Natural gas",
      "Electricity",
    ])
    await expect(items[0]).toHaveAttribute("aria-checked", "true")
  },
}

/** Picking another network asks for it by store's key. */
export const ElectricityPicked: Story = {
  name: "Electricity, picked",
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(select(canvas))
    await userEvent.click(
      await screen.findByRole("menuitemradio", { name: "Electricity" })
    )
    await expect(args.networks?.onPick).toHaveBeenCalledWith(
      "electric",
      expect.anything()
    )
  },
}

/** On electricity the bar says so. */
export const Electricity: Story = {
  args: {
    networks: {
      current: "electric",
      offered: ["gas", "electric"],
      onPick: fn(),
    },
  },
  play: async ({ canvas }) => {
    await expect(select(canvas)).toHaveTextContent("Electricity")
  },
}

/** One network: the name is still there, and the menu holds that one. */
export const OneNetwork: Story = {
  name: "One network",
  args: { networks: { current: "gas", offered: [], onPick: fn() } },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(select(canvas))
    const items = await screen.findAllByRole("menuitemradio")
    await expect(items.map((item) => item.textContent)).toEqual(["Natural gas"])
  },
}

/** While loading, or with Pick on the map under way: named, not to be used. */
export const Disabled: Story = {
  args: {
    networks: {
      current: "gas",
      offered: ["gas", "electric"],
      onPick: fn(),
      disabled: true,
    },
  },
  play: async ({ canvas }) => {
    await expect(select(canvas)).toBeDisabled()
  },
}

/** The Agent open: its button pressed, in the blue edge. */
export const AgentOpen: Story = {
  name: "Agent open",
  args: { agent: { open: true, onToggle: fn() } },
  play: async ({ canvas, args, userEvent }) => {
    const agent = canvas.getByRole("button", { name: "Agent" })
    await expect(agent).toHaveAttribute("aria-pressed", "true")
    await userEvent.click(agent)
    await expect(args.agent?.onToggle).toHaveBeenCalled()
  },
}

/** The Agent closed: the button is plain until pressed. */
export const AgentClosed: Story = {
  name: "Agent closed",
  args: { agent: { open: false, onToggle: fn() } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Agent" })).toHaveAttribute(
      "aria-pressed",
      "false"
    )
  },
}

/** Something waits for the person in the Agent: a purple dot, and said. */
export const AgentWaiting: Story = {
  name: "Agent waiting",
  args: { agent: { open: false, onToggle: fn(), waiting: true } },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", { name: "Agent, waiting for you" })
    ).toBeInTheDocument()
  },
}

/** While the network is read: the app mark moves until it is. */
export const Loading: Story = {
  args: { loading: true },
}
