import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState, type ComponentProps } from "react"
import { expect, fn } from "storybook/test"

import { cn } from "@/lib/utils"

import { ResizeHandle } from "./resize-handle"

/**
 * The draggable edge of a side panel or of the table drawer: drag, or the
 * arrow keys; Home goes back to the panel's own size, End to the largest.
 * Not in Figma, where the edge is the panel's border line.
 */
const meta = {
  title: "Layout/ResizeHandle",
  component: ResizeHandle,
  args: {
    label: "List width",
    size: 300,
    min: 240,
    max: 480,
    onResize: fn(),
    onReset: fn(),
  },
  render: function Render(args) {
    return <Panel {...args} />
  },
  parameters: { width: "chat" },
} satisfies Meta<typeof ResizeHandle>

export default meta
type Story = StoryObj<typeof meta>

/** A panel that keeps the width the handle reports, as the side panel does. */
function Panel(args: ComponentProps<typeof ResizeHandle>) {
  const [width, setWidth] = useState(args.size)
  return (
    <div
      className={cn(
        "relative rounded-md border bg-background type-ui-xs text-muted-foreground",
        args.edge !== "top" && "h-24"
      )}
      style={
        args.edge === "top"
          ? { height: width / 2.5, marginTop: 200 - width / 2.5 }
          : { width: width / 1.25 }
      }
    >
      <p className="p-2">{width} px</p>
      <ResizeHandle
        {...args}
        size={width}
        onResize={(next) => {
          args.onResize(next)
          setWidth(next)
        }}
        onReset={() => {
          args.onReset()
          setWidth(args.size)
        }}
      />
    </div>
  )
}

/** At rest: the line shows only on pointing or focus. */
export const AtRest: Story = { name: "At rest" }

/** Focused from the keyboard: the line shows. */
export const Focused: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab()
    await expect(
      canvas.getByRole("separator", { name: "List width" })
    ).toHaveFocus()
  },
}

/** Arrows move 16 px, Shift and an arrow 64; it stops at the bounds; Home resets, End goes widest. */
export const Keyboard: Story = {
  play: async ({ canvas, userEvent, args, step }) => {
    const handle = canvas.getByRole("separator", { name: "List width" })
    await userEvent.tab()
    await step("Arrow right widens by 16", async () => {
      await userEvent.keyboard("{ArrowRight}")
      await expect(handle).toHaveAttribute("aria-valuenow", "316")
    })
    await step(
      "Shift and arrow left narrows by 64, not past the least",
      async () => {
        await userEvent.keyboard("{Shift>}{ArrowLeft}{ArrowLeft}{/Shift}")
        await expect(handle).toHaveAttribute("aria-valuenow", "240")
      }
    )
    await step("End goes to the widest", async () => {
      await userEvent.keyboard("{End}")
      await expect(handle).toHaveAttribute("aria-valuenow", "480")
      await expect(args.onResize).toHaveBeenLastCalledWith(480)
    })
    await step("Home goes back to the panel's own width", async () => {
      await userEvent.keyboard("{Home}")
      await expect(args.onReset).toHaveBeenCalledOnce()
      await expect(handle).toHaveAttribute("aria-valuenow", "300")
    })
  },
}

/** On a right-hand panel the handle is on its left edge, so the arrows turn round. */
export const LeftEdge: Story = {
  name: "Left edge",
  args: { edge: "left", label: "Details width" },
  play: async ({ canvas, userEvent }) => {
    const handle = canvas.getByRole("separator", { name: "Details width" })
    await userEvent.tab()
    await userEvent.keyboard("{ArrowLeft}")
    await expect(handle).toHaveAttribute("aria-valuenow", "316")
  },
}

/** Dragged with the pointer: the width follows it, within min and max. */
export const Dragged: Story = {
  args: { onDraggingChange: fn() },
  play: async ({ canvas, userEvent, args }) => {
    const handle = canvas.getByRole("separator", { name: "List width" })
    const box = handle.getBoundingClientRect()
    const x = box.left + box.width / 2
    const y = box.top + box.height / 2
    await userEvent.pointer([
      { keys: "[MouseLeft>]", target: handle, coords: { x, y } },
      { target: handle, coords: { x: x + 40, y } },
    ])
    await expect(args.onDraggingChange).toHaveBeenLastCalledWith(true)
    await expect(handle).toHaveAttribute("aria-valuenow", "340")
    // Far past the widest: it stops at max.
    await userEvent.pointer({ target: handle, coords: { x: x + 900, y } })
    await expect(handle).toHaveAttribute("aria-valuenow", "480")
    await userEvent.pointer({ keys: "[/MouseLeft]", target: handle })
    await expect(args.onDraggingChange).toHaveBeenLastCalledWith(false)
  },
}

/** Dragged on the left edge: moving left widens the panel. */
export const DraggedOnTheLeft: Story = {
  name: "Dragged on the left",
  args: { edge: "left", label: "Details width" },
  play: async ({ canvas, userEvent }) => {
    const handle = canvas.getByRole("separator", { name: "Details width" })
    const box = handle.getBoundingClientRect()
    const x = box.left + box.width / 2
    const y = box.top + box.height / 2
    await userEvent.pointer([
      { keys: "[MouseLeft>]", target: handle, coords: { x, y } },
      { target: handle, coords: { x: x - 20, y } },
      { keys: "[/MouseLeft]", target: handle },
    ])
    await expect(handle).toHaveAttribute("aria-valuenow", "320")
  },
}

/** A right click is not a drag: moving after it changes nothing. */
export const RightClick: Story = {
  name: "Right click",
  play: async ({ canvas, userEvent, args }) => {
    const handle = canvas.getByRole("separator", { name: "List width" })
    const box = handle.getBoundingClientRect()
    const x = box.left + box.width / 2
    const y = box.top + box.height / 2
    await userEvent.pointer([
      { keys: "[MouseRight>]", target: handle, coords: { x, y } },
      { target: handle, coords: { x: x + 40, y } },
      { keys: "[/MouseRight]", target: handle },
    ])
    await expect(args.onResize).not.toHaveBeenCalled()
    await expect(handle).toHaveAttribute("aria-valuenow", "300")
  },
}

/** The table drawer's top edge: Arrow up makes it taller, Arrow down shorter. */
export const TopEdge: Story = {
  name: "Top edge",
  args: { edge: "top", label: "Table height", size: 300, min: 160, max: 480 },
  play: async ({ canvas, userEvent, args }) => {
    const handle = canvas.getByRole("separator", { name: "Table height" })
    await expect(handle).toHaveAttribute("aria-orientation", "horizontal")
    await userEvent.tab()
    await userEvent.keyboard("{ArrowUp}")
    await expect(handle).toHaveAttribute("aria-valuenow", "316")
    await userEvent.keyboard(
      "{Shift>}{ArrowDown}{ArrowDown}{ArrowDown}{/Shift}"
    )
    await expect(handle).toHaveAttribute("aria-valuenow", "160")
    await expect(args.onResize).toHaveBeenLastCalledWith(160)
  },
}

/** Dragged on the top edge: moving up makes the drawer taller. */
export const DraggedOnTheTop: Story = {
  name: "Dragged on the top",
  args: { edge: "top", label: "Table height", size: 300, min: 160, max: 480 },
  play: async ({ canvas, userEvent }) => {
    const handle = canvas.getByRole("separator", { name: "Table height" })
    const box = handle.getBoundingClientRect()
    const x = box.left + box.width / 2
    const y = box.top + box.height / 2
    await userEvent.pointer([
      { keys: "[MouseLeft>]", target: handle, coords: { x, y } },
      { target: handle, coords: { x, y: y - 40 } },
      { keys: "[/MouseLeft]", target: handle },
    ])
    await expect(handle).toHaveAttribute("aria-valuenow", "340")
  },
}
