import type { ReactNode } from "react"

import { Icon, type IconName } from "@/components/icons/icon"

/**
 * The thing clicked last, at the top of Details and History (Figma
 * PanelName, `8:410`): what kind of thing it is ("Section", "Pipeline",
 * "Selection", "Set") with its icon, its name, then what it comes to
 * ("5 sections · 374 mi"). The kind above the name is not in Figma yet.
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
  /** Its code, its count or where it belongs. */
  about: ReactNode
  /** Icon buttons for the thing, each named by a tooltip. */
  actions?: ReactNode
}) {
  return (
    <div className="flex items-center gap-1.5 pt-2 pr-2 pb-0.75 pl-3">
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="flex items-center gap-1 type-meta text-muted-foreground">
          <Icon name={icon} className="size-3.5" />
          {type}
        </p>
        <h2 className="type-body-strong break-words text-strong-foreground">
          {name}
        </h2>
        <p className="type-meta text-muted-foreground">{about}</p>
      </div>
      {actions}
    </div>
  )
}
