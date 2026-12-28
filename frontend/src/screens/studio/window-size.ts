import { useSyncExternalStore } from "react"

export const token = (name: string) =>
  parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue(name)
  ) || 0

/** Re-reads `measure` whenever the window changes size. */
export function useWindow<T>(measure: () => T): T {
  return useSyncExternalStore((changed) => {
    window.addEventListener("resize", changed)
    return () => window.removeEventListener("resize", changed)
  }, measure)
}
