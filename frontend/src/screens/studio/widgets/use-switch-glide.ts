import { useLayoutEffect, useRef } from "react"

const GLIDE = { duration: 150, easing: "ease-out" } as const

/**
 * A widget's body when its head's switch changes (Chart | Table; Figma
 * `114:1422`, strip 3): the new view fades in while the frame glides from
 * its old height to the new one, so the chat never jumps. Under reduced
 * motion a plain fade and no glide. Nothing moves on the first drawing or
 * when the same view is drawn again: only a press on the switch, which
 * calls `before` first so the old height is measured while it still shows.
 */
export function useSwitchGlide<T extends HTMLElement>(
  view: string | undefined
) {
  const body = useRef<T>(null)
  const from = useRef<number | null>(null)

  useLayoutEffect(() => {
    const el = body.current
    const was = from.current
    from.current = null
    // `animate` is missing where nothing is drawn (jsdom): nothing to move.
    if (!el || was === null || typeof el.animate !== "function") return
    el.animate([{ opacity: 0 }, { opacity: 1 }], GLIDE)
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const now = el.offsetHeight
    if (now === was) return
    el.style.overflow = "hidden"
    el.animate(
      [{ height: `${was}px` }, { height: `${now}px` }],
      GLIDE
    ).onfinish = () => {
      el.style.overflow = ""
    }
  }, [view])

  const before = () => {
    from.current = body.current?.offsetHeight ?? null
  }
  return { body, before }
}
