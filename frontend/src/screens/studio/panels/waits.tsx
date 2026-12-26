import type { ReactNode } from "react"

export function Waits({ id, children }: { id: string; children: ReactNode }) {
  return (
    <div
      data-waits={id}
      tabIndex={-1}
      className="w-full rounded-lg outline-none empty:hidden focus-visible:ring-2 focus-visible:ring-ring/50"
    >
      {children}
    </div>
  )
}
