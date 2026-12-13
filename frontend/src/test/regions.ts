import type { Region } from "@/screens/studio/left-panel-context"

const all = { agent: true, list: true, right: true }

/**
 * Every region open and shown, for a part tested without the screen. `right:
 * false` has the right panel closed, as Studio opens.
 */
export function everyRegion(
  overrides: Partial<{
    show: (region: Region) => void
    keep: () => void
    quiet: () => void
    right: boolean
  }> = {}
) {
  const { right = true, ...handlers } = overrides
  const regions = { ...all, right }
  return {
    open: regions,
    shown: regions,
    show: () => {},
    toggle: () => {},
    restore: () => {},
    keep: () => {},
    quiet: () => {},
    ...handlers,
  }
}
