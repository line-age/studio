import { act, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { Chat } from "@/data/agent/chats"

import { ChatsMenu } from "./chats-menu"

/* When the open menu asks for the chats again; its states are its stories. */

const chat = (working: boolean): Chat => ({
  id: "c-1",
  title: "Sizes",
  firstWords: "Which have no diameter?",
  askedAt: "2026-12-26T10:00:00Z",
  working,
})

function menu(working: boolean) {
  const onLook = vi.fn()
  render(
    <ChatsMenu
      title="Sizes"
      chats={[chat(working)]}
      current="c-1"
      onLook={onLook}
      onOpen={vi.fn()}
      onRename={vi.fn()}
      onDelete={vi.fn()}
      waitingIn={vi.fn()}
    />
  )
  fireEvent.click(screen.getByRole("button", { name: "Sizes" }))
  return onLook
}

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

describe("ChatsMenu", () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it("looks again every 3 seconds while a chat is being answered", async () => {
    const onLook = menu(true)
    await pass(6500)
    expect(onLook).toHaveBeenCalledTimes(3)
  })

  it("looks once when nothing is being answered", async () => {
    const onLook = menu(false)
    await pass(6500)
    expect(onLook).toHaveBeenCalledOnce()
  })
})
