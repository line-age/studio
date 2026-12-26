import { useLayoutEffect, useRef, type ReactNode } from "react"

const GLIDE = { duration: 150, easing: "ease-out" } as const

export function RowGlide({
  view,
  children,
}: {
  view: string
  children: ReactNode
}) {
  const row = useRef<HTMLDivElement>(null)
  const last = useRef<{ view: string; height: number } | null>(null)

  useLayoutEffect(() => {
    const el = row.current
    if (!el) return
    const was = last.current
    const height = el.offsetHeight
    last.current = { view, height }
    if (!was || was.view === view) return
    if (view === "read" && document.activeElement === document.body)
      el.querySelector("button")?.focus({ preventScroll: true })
    if (was.height === height) return
    if (typeof el.animate !== "function") return
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    el.animate(
      [
        { height: `${was.height}px`, overflow: "clip" },
        { height: `${height}px`, overflow: "clip" },
      ],
      GLIDE
    )
  })

  return <div ref={row}>{children}</div>
}
