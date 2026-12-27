import type { ComponentProps } from "react"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { Composer } from "./composer"
import type { MentionGroup } from "./mention-menu"

describe("the message box", () => {
  it("sends on Enter and starts a new line on Shift+Enter", async () => {
    const onSend = vi.fn()
    render(<Composer placeholder="Ask" onSend={onSend} />)
    const box = screen.getByLabelText("Message to the Agent")
    await userEvent.type(box, "first{Shift>}{Enter}{/Shift}second")
    expect(onSend).not.toHaveBeenCalled()
    await userEvent.keyboard("{Enter}")
    expect(onSend).toHaveBeenCalledWith("first\nsecond", [])
    expect(box).toHaveValue("")
  })

  it("keeps the words when the message was not taken", async () => {
    const onSend = vi.fn(() => false)
    render(<Composer placeholder="Ask" onSend={onSend} />)
    const box = screen.getByLabelText("Message to the Agent")
    await userEvent.type(box, "who owns it?{Enter}")
    expect(onSend).toHaveBeenCalledWith("who owns it?", [])
    expect(box).toHaveValue("who owns it?")
  })

  it("does not send an empty message on Enter", async () => {
    const onSend = vi.fn()
    render(<Composer placeholder="Ask" onSend={onSend} />)
    await userEvent.type(
      screen.getByLabelText("Message to the Agent"),
      "  {Enter}"
    )
    expect(onSend).not.toHaveBeenCalled()
  })

  it("turns send into Stop while the Agent works", async () => {
    const onSend = vi.fn()
    const onStop = vi.fn()
    const { rerender } = render(
      <Composer placeholder="Ask" onSend={onSend} onStop={onStop} />
    )
    expect(screen.queryByRole("button", { name: "Send" })).toBeNull()
    await userEvent.click(screen.getByRole("button", { name: "Stop" }))
    expect(onStop).toHaveBeenCalledOnce()
    expect(onSend).not.toHaveBeenCalled()
    rerender(<Composer placeholder="Ask" onSend={onSend} />)
    expect(screen.queryByRole("button", { name: "Stop" })).toBeNull()
    expect(screen.getByRole("button", { name: "Send" })).toBeInTheDocument()
  })
})

const GROUPS: MentionGroup<string>[] = [
  {
    name: "Pipelines",
    options: [
      {
        key: "p-1",
        icon: "branch",
        label: "Harlow trunk",
        meta: "12 sections",
        pick: { name: "Harlow trunk", item: "p-1" },
      },
    ],
  },
  {
    name: "Sections",
    options: [
      {
        key: "s-1",
        icon: "section",
        label: "Orrin to Tolland",
        pick: { name: "Orrin to Tolland", item: "s-1" },
      },
    ],
  },
]
const find = (query: string) =>
  GROUPS.map((group) => ({
    ...group,
    options: group.options.filter((o) =>
      o.label.toLowerCase().includes(query.toLowerCase())
    ),
  })).filter((group) => group.options.length > 0)

describe("naming a thing with @", () => {
  const open = (
    more: Partial<ComponentProps<typeof Composer<string>>> = {}
  ) => {
    const onSend = vi.fn()
    render(
      <Composer placeholder="Ask" mentions={find} onSend={onSend} {...more} />
    )
    const box = screen.getByRole("textbox", { name: "Message to the Agent" })
    return { box, onSend, user: userEvent.setup() }
  }
  const tags = () =>
    [...document.querySelectorAll("[data-tag]")].map((t) => t.textContent)

  it("offers a list only at the start of a word", async () => {
    const { box, user } = open()
    await user.type(box, "me@")
    expect(screen.queryByRole("listbox")).toBeNull()
    await user.type(box, " @")
    expect(screen.getAllByRole("option")).toHaveLength(2)
  })

  it("keeps each pick in the words, where it was typed", async () => {
    const { box, user, onSend } = open()
    await user.type(box, "Is @har{Enter}older than @tol{Enter}")
    expect(box).toHaveValue("Is @Harlow trunk older than @Orrin to Tolland ")
    expect(tags()).toEqual(["@Harlow trunk", "@Orrin to Tolland"])
    expect(onSend).not.toHaveBeenCalled()
    await user.keyboard("{Enter}")
    expect(onSend).toHaveBeenCalledWith(
      "Is @Harlow trunk older than @Orrin to Tolland ",
      [
        { start: 3, end: 16, item: "p-1" },
        { start: 28, end: 45, item: "s-1" },
      ]
    )
    expect(box).toHaveValue("")
    expect(tags()).toEqual([])
  })

  it("closes a question mark up to the tag before it", async () => {
    const { box, user } = open()
    await user.type(box, "Is it @har{Enter}? Yes")
    expect(box).toHaveValue("Is it @Harlow trunk? Yes")
    expect(tags()).toEqual(["@Harlow trunk"])
  })

  it("moves through the list by arrow, and picks with a click", async () => {
    const { box, user } = open()
    await user.type(box, "@{ArrowDown}")
    expect(
      screen.getByRole("option", { name: /Orrin/, selected: true })
    ).toBeInTheDocument()
    expect(box).toHaveAttribute(
      "aria-activedescendant",
      screen.getByRole("option", { name: /Orrin/ }).id
    )
    await user.keyboard("{ArrowDown}")
    expect(
      screen.getByRole("option", { name: /Harlow/, selected: true })
    ).toBeInTheDocument()
    await user.click(screen.getByRole("option", { name: /Orrin/ }))
    expect(box).toHaveValue("@Orrin to Tolland ")
    expect(box).toHaveFocus()
    expect(screen.queryByRole("listbox")).toBeNull()
  })

  it("takes a whole tag off with Backspace, and with Delete before it", async () => {
    const { box, user } = open()
    await user.type(box, "Is @har{Enter}")
    await user.keyboard("{Backspace}{Backspace}")
    expect(box).toHaveValue("Is ")
    expect(tags()).toEqual([])
    await user.type(box, "@har{Enter}")
    ;(box as HTMLTextAreaElement).setSelectionRange(3, 3)
    await user.keyboard("{Delete}")
    expect(box).toHaveValue("Is  ")
  })

  it("puts the list away on Escape, and sends on the next Enter", async () => {
    const { box, user, onSend } = open()
    await user.type(box, "@har{Escape}")
    expect(screen.queryByRole("listbox")).toBeNull()
    await user.keyboard("{Enter}")
    expect(onSend).toHaveBeenCalledWith("@har", [])
  })

  it("offers the list again for a new mark where one was put away", async () => {
    const { box, user } = open()
    await user.type(box, "Is old", { initialSelectionStart: 0 })
    ;(box as HTMLTextAreaElement).setSelectionRange(3, 3)
    await user.keyboard("@{Escape}{Backspace}@")
    expect(screen.getAllByRole("option")).toHaveLength(2)
  })

  it("starts a new line on Shift+Enter, list or no list", async () => {
    const { box, user } = open()
    await user.type(box, "@har{Shift>}{Enter}{/Shift}")
    expect(box).toHaveValue("@har\n")
  })

  it("brings a tag back with its words", async () => {
    const { box, user } = open()
    await user.type(box, "Is @har{Enter}old")
    ;(box as HTMLTextAreaElement).setSelectionRange(3, 16)
    const cut = await user.cut()
    expect(tags()).toEqual([])
    await user.paste(cut)
    expect(box).toHaveValue("Is @Harlow trunk old")
    expect(tags()).toEqual(["@Harlow trunk"])
  })

  it("says when nothing matches, and is out of the way once a space follows", async () => {
    const { box, user, onSend } = open()
    await user.type(box, "@zz")
    expect(screen.getAllByText("Nothing matches “zz”.")).toHaveLength(2)
    await user.type(box, " top")
    expect(screen.queryByText(/Nothing matches/)).toBeNull()
    await user.keyboard("{Enter}")
    expect(onSend).toHaveBeenCalledWith("@zz top", [])
  })

  it("does what an option does, and leaves no mark behind", async () => {
    const act = vi.fn()
    const { box, user } = open({
      mentions: () => [
        {
          name: "Pick",
          options: [{ key: "x", icon: "pin", label: "On the map", pick: act }],
        },
      ],
    })
    await user.type(box, "Is @{Enter}")
    expect(act).toHaveBeenCalledOnce()
    expect(box).toHaveValue("Is ")
  })

  it("says whether the words hold a tag, and puts a draft's tags back", async () => {
    const onTagged = vi.fn()
    const { box, user } = open({
      onTagged,
      draft: {
        text: "Is @Harlow trunk old?",
        tags: [{ start: 3, end: 16, item: "p-1" }],
        nonce: 1,
      },
    })
    expect(tags()).toEqual(["@Harlow trunk"])
    expect(onTagged).toHaveBeenLastCalledWith(true)
    await user.clear(box)
    expect(onTagged).toHaveBeenLastCalledWith(false)
  })
})
