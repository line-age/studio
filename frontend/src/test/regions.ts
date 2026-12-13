import type { Region } from "@/screens/studio/left-panel-context"

const all = { agent: true, list: true, right: true }

/** Every region open and shown, for a part tested without the screen. */
export function everyRegion(
  overrides: Partial<{ show: (region: Region) => void; keep: () => void }> = {}
) {
  return {
    open: all,
    shown: all,
    show: () => {},
    toggle: () => {},
    restore: () => {},
    keep: () => {},
    ...overrides,
  }
}
