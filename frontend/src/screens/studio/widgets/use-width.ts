import { useCallback, useState } from "react"

/**
 * An element's drawn width in CSS pixels, kept current as its container is
 * resized (the chat panel is): a ResizeObserver, not the window. 0 until it
 * is first measured, and where nothing measures (jsdom): callers fall back to
 * the width the chart was designed at.
 */
export function useWidth<T extends Element>(): [
  ref: (node: T | null) => void,
  width: number,
] {
  const [width, setWidth] = useState(0)
  const ref = useCallback((node: T | null) => {
    if (!node || typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.round(entry.contentRect.width))
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return [ref, width]
}
