import type { ReactNode } from "react"

/**
 * The thing clicked last, at the top of Details and History (Figma
 * PanelName, `8:410`): its name, then what it is ("Pipeline · 5 sections",
 * "Section · S-0140", "Set · 38 sections"). No trail above it. `actions`
 * are its icon buttons at the right.
 */
export function PanelName({
  name,
  kind,
  actions,
}: {
  /** Its name; a thing no source names says so with the orange word. */
  name: ReactNode
  /** What it is, and its code or count. */
  kind: ReactNode
  /** Icon buttons for the thing, each named by a tooltip. */
  actions?: ReactNode
}) {
  return (
    <div className="flex items-center gap-1.5 pt-2 pr-2 pb-0.75 pl-3">
      <div className="flex min-w-0 flex-1 flex-col">
        <h2 className="type-body-strong break-words text-strong-foreground">
          {name}
        </h2>
        <p className="type-meta text-muted-foreground">{kind}</p>
      </div>
      {actions}
    </div>
  )
}
