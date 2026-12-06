import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen, waitFor } from "storybook/test"

import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxValue,
  useComboboxAnchor,
} from "./combobox"

/**
 * shadcn's Combobox, base-nova: a box to type in with a list that narrows.
 * The filters' First shown by and Traced by are built on the chips form.
 */
const meta = {
  title: "UI/Combobox",
  component: Combobox,
  args: { onValueChange: fn() },
} satisfies Meta<typeof Combobox>

export default meta
type Story = StoryObj<typeof meta>

const TOWNS = ["Alder", "Birch", "Calder", "Dale", "Elm", "Harlow"]

/** One choice: type to narrow, pick one. */
export const Single: Story = {
  render: (args) => (
    <Combobox items={TOWNS} {...args}>
      <ComboboxInput aria-label="Town" placeholder="Find a town" />
      <ComboboxContent>
        <ComboboxEmpty>Nothing matches.</ComboboxEmpty>
        <ComboboxList aria-label="Towns">
          {(town: string) => (
            <ComboboxItem key={town} value={town}>
              {town}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  ),
  play: async ({ canvas, userEvent, args }) => {
    const box = canvas.getByRole("combobox", { name: "Town" })
    await userEvent.type(box, "ca")
    await userEvent.click(await screen.findByRole("option", { name: "Calder" }))
    await expect(box).toHaveValue("Calder")
    await expect(args.onValueChange).toHaveBeenCalled()
  },
}

/** Nothing matches what was typed: the list says so. */
export const NothingMatches: Story = {
  name: "Nothing matches",
  // As the app's attach picker has it: no arrow button. While the list is
  // open, Base UI hides all but the input from a screen reader, and the
  // arrow button inside the hidden part trips axe (aria-hidden-focus).
  render: (args) => (
    <Combobox items={TOWNS} {...args}>
      <ComboboxInput
        aria-label="Town"
        placeholder="Find a town"
        showTrigger={false}
      />
      <ComboboxContent>
        <ComboboxEmpty>Nothing matches.</ComboboxEmpty>
        <ComboboxList aria-label="Towns">
          {(town: string) => (
            <ComboboxItem key={town} value={town}>
              {town}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole("combobox", { name: "Town" }), "zz")
    const empty = await screen.findByText("Nothing matches.")
    // The list marks itself empty a moment after the filter runs.
    await waitFor(() => expect(empty).toBeVisible())
  },
}

function Chips(args: Story["args"]) {
  const anchor = useComboboxAnchor()
  return (
    <Combobox
      multiple
      items={TOWNS}
      defaultValue={["Alder", "Birch"]}
      {...args}
    >
      <ComboboxChips ref={anchor} className="w-full">
        <ComboboxValue>
          {(chosen: string[]) => (
            <>
              {chosen.map((town) => (
                <ComboboxChip
                  key={town}
                  aria-label={town}
                  removeLabel={`Remove ${town}`}
                >
                  {town}
                </ComboboxChip>
              ))}
              <ComboboxChipsInput aria-label="Towns" />
            </>
          )}
        </ComboboxValue>
      </ComboboxChips>
      <ComboboxContent anchor={anchor}>
        <ComboboxEmpty>Nothing matches.</ComboboxEmpty>
        <ComboboxList aria-label="Towns">
          {(town: string) => (
            <ComboboxItem key={town} value={town}>
              {town}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}

/** Several choices, each a chip with its own remove button. */
export const SeveralChips: Story = {
  name: "Several, as chips",
  render: (args) => <Chips {...args} />,
}

/** A chip's remove button takes that one off. */
export const RemovingAChip: Story = {
  name: "Removing a chip",
  render: (args) => <Chips {...args} />,
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Remove Alder" }))
    await expect(canvas.queryByText("Alder")).toBeNull()
    await expect(args.onValueChange).toHaveBeenCalled()
  },
}

/** Disabled. */
export const Disabled: Story = {
  render: (args) => (
    <Combobox items={TOWNS} {...args}>
      <ComboboxInput aria-label="Town" placeholder="Find a town" disabled />
      <ComboboxContent>
        <ComboboxList aria-label="Towns">
          {(town: string) => (
            <ComboboxItem key={town} value={town}>
              {town}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  ),
}
