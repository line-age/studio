import { act, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { Chat } from "@/data/agent/chats"

import { ChatsList } from "./chats-list"

/* When the list asks for the chats again; its states are its stories. */

const chat = (working: boolean): Chat => ({
  id: 1,
  threadId: "t-1",
  title: "Sizes",
  askedAt: "2026-12-26T10:00:00Z",
  working,
})

function list(working: boolean) {
  const onLook = vi.fn()
  render(
    <ChatsList
      chats={[chat(working)]}
      onLook={onLook}
      onOpen={vi.fn()}
      onRename={vi.fn()}
      onDelete={vi.fn()}
      waitingIn={vi.fn()}
    />
  )
  return onLook
}

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

describe("ChatsList", () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it("looks again every 3 seconds while a chat is being answered", async () => {
    const onLook = list(true)
    await pass(6500)
    expect(onLook).toHaveBeenCalledTimes(3)
  })

  it("looks once when nothing is being answered", async () => {
    const onLook = list(false)
    await pass(6500)
    expect(onLook).toHaveBeenCalledOnce()
  })

  it("puts chats under the day they were last asked, with the year only for another year", () => {
    vi.setSystemTime(new Date("2027-01-05T12:00:00Z"))
    const asked = (id: number, askedAt: string) => ({
      ...chat(false),
      id,
      title: `Chat ${id}`,
      askedAt,
    })
    render(
      <ChatsList
        chats={[
          asked(3, "2027-01-04T12:00:00Z"),
          asked(2, "2027-01-04T10:00:00Z"),
          asked(1, "2026-12-13T12:00:00Z"),
        ]}
        onLook={vi.fn()}
        onOpen={vi.fn()}
        onRename={vi.fn()}
        onDelete={vi.fn()}
        waitingIn={vi.fn()}
      />
    )
    expect(
      screen.getAllByRole("heading").map((heading) => heading.textContent)
    ).toEqual(["4 January", "13 December 2026"])
    expect(screen.getAllByRole("listitem")).toHaveLength(3)
  })
})
