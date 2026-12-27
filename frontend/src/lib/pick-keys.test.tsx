import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { onPickKeys } from "./pick-keys"

/** A search box over three choices, the last not to be picked. */
function show(names = ["Harlow", "Dunmere"]) {
  const onPick = vi.fn()
  render(
    <div role="group" onKeyDown={onPickKeys}>
      <input type="search" aria-label="Find" />
      {names.map((name) => (
        <button key={name} data-pick="" onClick={() => onPick(name)}>
          {name}
        </button>
      ))}
      <button data-pick="" disabled>
        Ashby
      </button>
    </div>
  )
  const box = screen.getByRole("searchbox")
  box.focus()
  return { box, onPick }
}
const choice = (name: string) => screen.getByRole("button", { name })

describe("the keys of a pop-up with a search box", () => {
  it("goes down the list and stops at the last that can be picked", async () => {
    show()
    await userEvent.keyboard("{ArrowDown}")
    expect(choice("Harlow")).toHaveFocus()
    await userEvent.keyboard("{ArrowDown}{ArrowDown}")
    expect(choice("Dunmere")).toHaveFocus()
  })

  it("goes up the list and back into the box", async () => {
    const { box } = show()
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowUp}")
    expect(choice("Harlow")).toHaveFocus()
    await userEvent.keyboard("{ArrowUp}")
    expect(box).toHaveFocus()
  })

  it("jumps to the ends of the list with Home and End", async () => {
    show()
    await userEvent.keyboard("{ArrowDown}{End}")
    expect(choice("Dunmere")).toHaveFocus()
    await userEvent.keyboard("{Home}")
    expect(choice("Harlow")).toHaveFocus()
  })

  it("goes on typing in the box from the list", async () => {
    const { box } = show()
    await userEvent.keyboard("{ArrowDown}du")
    expect(box).toHaveFocus()
    expect(box).toHaveValue("du")
  })

  it("keeps a letter typed in the list from the map's own keys", async () => {
    const onKey = vi.fn()
    window.addEventListener("keydown", onKey)
    show()
    await userEvent.keyboard("{ArrowDown}")
    onKey.mockClear()
    await userEvent.keyboard("l")
    expect(onKey).not.toHaveBeenCalled()
    window.removeEventListener("keydown", onKey)
  })

  it("picks the only choice left with Enter in the box", async () => {
    const { onPick } = show(["Harlow"])
    await userEvent.keyboard("{Enter}")
    expect(onPick).toHaveBeenCalledExactlyOnceWith("Harlow")
  })

  it("does not guess with Enter while several are left", async () => {
    const { onPick } = show()
    await userEvent.keyboard("{Enter}")
    expect(onPick).not.toHaveBeenCalled()
  })
})
