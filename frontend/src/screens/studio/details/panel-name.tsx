import type { ReactNode } from "react"

import { Icon, type IconName } from "@/components/icons/icon"

/**
 * The thing clicked last, at the top of Details and History (Figma
 * `384:3378`, design 1): its kind's icon on a tile, its name, then one
 * quiet line, the kind and what tells it apart ("Section · S-0143").
 * `actions` are its icon buttons at the right.
 */
export function PanelName({
  type,
  icon,
  name,
  about,
  actions,
}: {
  /** What kind of thing it is: "Section", "Pipeline". */
  type: string
  /** The kind's icon, so kinds tell apart at a glance. */
  icon: IconName
  /** Its name; a thing no source names says so with the orange word. */
  name: ReactNode
  /** Its code, its count or where it belongs; none when its name says it all. */
  about?: ReactNode
  /** Icon buttons for the thing, each named by a tooltip. */
  actions?: ReactNode
}) {
  return (
    <div className="flex items-center gap-2.5 p-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-subtle text-primary">
        <Icon name={icon} className="size-4.5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <h2 className="type-title break-words text-strong-foreground">
          {name}
        </h2>
        <p className="type-meta text-muted-foreground">
          {type}
          {about && <> · {about}</>}
        </p>
      </div>
      {actions}
    </div>
  )
}
