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
  /** What kind of thing it is: "Section", "Pipeline"; none when its name says so. */
  type?: string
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
    <div className="flex items-center gap-2 px-3 py-2">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary-subtle text-primary">
        <Icon name={icon} className="size-4" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <h2 className="type-body-strong break-words text-strong-foreground">
          {name}
        </h2>
        <p className="type-meta text-muted-foreground">
          {type}
          {type && about && " · "}
          {about}
        </p>
      </div>
      {actions}
    </div>
  )
}
