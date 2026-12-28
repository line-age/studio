import { useEffect } from "react"
import { create } from "zustand"

/*
 * What the Agent is doing, for the parts outside its chat that show it: the
 * rail's mark moves while it works, and the browser tab says a search runs
 * (logo canvas, boards H and I). The chat says it; nothing else decides it.
 */

export type AgentActivity = "idle" | "thinking" | "searching"

/** Presses of Esc the map used to close something: they do not stop the Agent. */
export const escapesUsed = new WeakSet<Event>()

export const useAgentActivity = create<{
  activity: AgentActivity
  setActivity: (activity: AgentActivity) => void
}>((set) => ({
  activity: "idle",
  setActivity: (activity) => set({ activity }),
}))

/** The tab's title while a search runs, so it can be seen from another tab. */
export const SEARCHING_TITLE_PREFIX = "Searching · "

const FAVICON = "/favicon.svg"
const FAVICON_WORKING = "/favicon-working.svg"

/**
 * Tells the rest of the screen what the Agent is doing, and puts it on the
 * browser tab while a search runs. Back to idle when the chat closes.
 */
export function useReportAgentActivity(activity: AgentActivity) {
  const setActivity = useAgentActivity((s) => s.setActivity)
  useEffect(() => {
    setActivity(activity)
    if (activity !== "searching") return
    const title = document.title
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    document.title = `${SEARCHING_TITLE_PREFIX}${title}`
    icon?.setAttribute("href", FAVICON_WORKING)
    return () => {
      document.title = title
      icon?.setAttribute("href", FAVICON)
    }
  }, [activity, setActivity])
  useEffect(() => () => setActivity("idle"), [setActivity])
}
