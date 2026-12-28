import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"

import {
  RegionActionsContext,
  RegionsContext,
  type Region,
  type RegionActions,
  type RegionsValue,
} from "./left-panel-context"
import { useStudio } from "./studio-store"
import { token, useWindow } from "./window-size"

/** The least the map keeps beside the side regions. */
const MAP_MIN_WIDTH = 400

const REGIONS = ["agent", "list", "right"] as const
const WIDTH_TOKEN: Record<Region, string> = {
  agent: "--layout-agent",
  list: "--layout-panel-left",
  right: "--layout-panel-right",
}

export function RegionsProvider({ children }: { children: ReactNode }) {
  const { regions, actions } = useRegionState()
  return (
    <RegionActionsContext value={actions}>
      <RegionsContext value={regions}>{children}</RegionsContext>
    </RegionActionsContext>
  )
}

/**
 * The side regions, each opened and closed on its own. When the window has
 * no room for every open one beside a working map, as at 200% zoom (WCAG
 * 1.4.10), only one shows: the one asked for last, or the right panel after
 * a new selection.
 */
function useRegionState(): { regions: RegionsValue; actions: RegionActions } {
  // The table and the right panel start closed (the owner, 2026-12-13):
  // the right panel opens when something is clicked or selected. The Agent
  // starts closed too (the owner, 2026-12-20): only the list shows.
  const [open, setOpen] = useState<Record<Region, boolean>>({
    agent: false,
    list: true,
    right: false,
  })
  const needed = REGIONS.reduce(
    (sum, r) => sum + (open[r] ? token(WIDTH_TOKEN[r]) : 0),
    MAP_MIN_WIDTH
  )
  const narrow = useWindow(() => window.innerWidth < needed)
  const selection = useStudio((s) => s.selection)
  const clicked = useStudio((s) => s.clicked)
  const [seen, setSeen] = useState(clicked)
  const [front, setFront] = useState<{
    region: Region
    selection: typeof selection
    kept: boolean
  }>({ region: "list", selection, kept: false })
  let now = front
  // A click on a section or a pipeline, several lines picked on the map and
  // the table's first tick open the right panel; the chat changes the
  // selection and leaves it as it is (the owner, 2026-12-28). It also comes
  // in front, so on a narrow window it is the one that shows.
  if (seen !== clicked) {
    setSeen(clicked)
    if (clicked && (clicked.opened ?? clicked.kind !== "selection")) {
      if (!open.right) setOpen({ ...open, right: true })
      now = { region: "right", selection, kept: false }
      setFront(now)
    }
  }
  // A new selection brings the right panel in front, unless the list made it.
  if (now.selection !== selection) {
    now = {
      region: now.kept ? now.region : "right",
      selection,
      kept: false,
    }
    setFront(now)
  }
  const shown = useMemo(() => {
    const ahead = open[now.region]
      ? now.region
      : (["right", "list", "agent"] as const).find((r) => open[r])
    return {
      agent: open.agent && (!narrow || ahead === "agent"),
      list: open.list && (!narrow || ahead === "list"),
      right: open.right && (!narrow || ahead === "right"),
    }
  }, [open, narrow, now.region])
  const latest = useRef(shown)
  useLayoutEffect(() => {
    latest.current = shown
  }, [shown])
  const actions = useMemo<RegionActions>(() => {
    const show = (region: Region) => {
      setOpen((was) => (was[region] ? was : { ...was, [region]: true }))
      setFront((was) => ({ ...was, region, kept: false }))
    }
    return {
      show,
      toggle: (region) => {
        if (latest.current[region])
          setOpen((was) => ({ ...was, [region]: false }))
        else show(region)
      },
      restore: (next) => setOpen({ ...next }),
      keep: () => setFront((was) => ({ ...was, region: "list", kept: true })),
    }
  }, [])
  const regions = useMemo(
    () => ({ open, shown, ...actions }),
    [open, shown, actions]
  )
  return { regions, actions }
}
