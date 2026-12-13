import { renderHook } from "@testing-library/react"
import { afterEach, beforeEach, expect, it } from "vitest"

import {
  SEARCHING_TITLE_PREFIX,
  useAgentActivity,
  useReportAgentActivity,
  type AgentActivity,
} from "./agent-activity"

function favicon() {
  return document.querySelector('link[rel="icon"]')?.getAttribute("href")
}

beforeEach(() => {
  document.title = "Lineage Studio"
  const link = document.createElement("link")
  link.rel = "icon"
  link.href = "/favicon.svg"
  document.head.append(link)
})

afterEach(() => {
  document.querySelector('link[rel="icon"]')?.remove()
})

function report(activity: AgentActivity) {
  return renderHook(
    (props: { activity: AgentActivity }) =>
      useReportAgentActivity(props.activity),
    { initialProps: { activity } }
  )
}

it("says on the browser tab that a search runs, and stops saying it when it ends", () => {
  const { rerender } = report("searching")
  expect(document.title).toBe(`${SEARCHING_TITLE_PREFIX}Lineage Studio`)
  expect(favicon()).toBe("/favicon-working.svg")

  rerender({ activity: "idle" })
  expect(document.title).toBe("Lineage Studio")
  expect(favicon()).toBe("/favicon.svg")
})

it("leaves the tab alone while the Agent only reads", () => {
  report("thinking")
  expect(document.title).toBe("Lineage Studio")
  expect(favicon()).toBe("/favicon.svg")
})

it("tells the rest of the screen what the Agent does, and idle once the chat closes", () => {
  const { rerender, unmount } = report("thinking")
  expect(useAgentActivity.getState().activity).toBe("thinking")

  rerender({ activity: "searching" })
  expect(useAgentActivity.getState().activity).toBe("searching")

  unmount()
  expect(useAgentActivity.getState().activity).toBe("idle")
  expect(document.title).toBe("Lineage Studio")
})
