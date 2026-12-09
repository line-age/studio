import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { Icon } from "@/components/icons/icon"

import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
} from "./input-group"
import { Kbd } from "./kbd"

/**
 * shadcn's Input Group, base-nova: a box with something before or after
 * what is typed. The list's search and the Agent's composer are built on it.
 */
const meta = {
  title: "UI/InputGroup",
  component: InputGroup,
} satisfies Meta<typeof InputGroup>

export default meta
type Story = StoryObj<typeof meta>

/** A search: the glass before what is typed, as Figma draws it. */
export const Search: Story = {
  render: () => (
    <InputGroup>
      <InputGroupAddon>
        <Icon name="search" />
      </InputGroupAddon>
      <InputGroupInput aria-label="Search" placeholder="Search sections" />
    </InputGroup>
  ),
}

/** A clear button after what is typed; it is pressed, not the box. */
export const WithButton: Story = {
  name: "With button",
  args: { onClick: fn() },
  render: (args) => (
    <InputGroup>
      <InputGroupAddon>
        <Icon name="search" />
      </InputGroupAddon>
      <InputGroupInput aria-label="Search" defaultValue="Alder" />
      <InputGroupAddon align="inline-end">
        <InputGroupButton
          size="icon-xs"
          aria-label="Clear"
          // The spy is the group's `onClick` arg; the button reports to it.
          onClick={() => (args.onClick as () => void)()}
        >
          <Icon name="close" />
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  ),
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Clear" }))
    await expect(args.onClick).toHaveBeenCalledOnce()
  },
}

/** A unit after the number, and a key hint. */
export const WithText: Story = {
  name: "With text",
  render: () => (
    <div className="flex flex-col gap-2">
      <InputGroup>
        <InputGroupInput aria-label="Diameter" defaultValue="20" />
        <InputGroupAddon align="inline-end">
          <InputGroupText>in</InputGroupText>
        </InputGroupAddon>
      </InputGroup>
      <InputGroup>
        <InputGroupInput aria-label="Search" placeholder="Search" />
        <InputGroupAddon align="inline-end">
          <Kbd>/</Kbd>
        </InputGroupAddon>
      </InputGroup>
    </div>
  ),
}

/** A click on the addon puts the cursor in the box. */
export const FocusFromAddon: Story = {
  name: "Focus from addon",
  render: () => (
    <InputGroup>
      <InputGroupAddon>
        <InputGroupText>From</InputGroupText>
      </InputGroupAddon>
      <InputGroupInput aria-label="From km" />
    </InputGroup>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByText("From"))
    await expect(canvas.getByRole("textbox", { name: "From km" })).toHaveFocus()
  },
}

/** A text area with a row of actions under it, as the composer has. */
export const TextareaWithActions: Story = {
  name: "Textarea with actions",
  parameters: { width: "chat" },
  render: () => (
    <InputGroup>
      <InputGroupTextarea aria-label="Message" placeholder="Ask the Agent" />
      <InputGroupAddon align="block-end">
        <InputGroupButton size="icon-xs" aria-label="Attach">
          <Icon name="plus" />
        </InputGroupButton>
        <InputGroupButton
          size="icon-xs"
          variant="default"
          className="ml-auto"
          aria-label="Send"
        >
          <Icon name="arrow-up" />
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  ),
}

/** A value that breaks a rule: the whole group turns red. */
export const Invalid: Story = {
  render: () => (
    <InputGroup>
      <InputGroupInput aria-label="Diameter" defaultValue="20" aria-invalid />
      <InputGroupAddon align="inline-end">
        <InputGroupText>?</InputGroupText>
      </InputGroupAddon>
    </InputGroup>
  ),
}

/** Disabled: the whole group fades. */
export const Disabled: Story = {
  render: () => (
    <InputGroup data-disabled="true">
      <InputGroupAddon>
        <Icon name="search" />
      </InputGroupAddon>
      <InputGroupInput aria-label="Search" placeholder="Search" disabled />
    </InputGroup>
  ),
}
