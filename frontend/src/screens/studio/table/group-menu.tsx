import type { ReactElement } from "react"

import { Icon } from "@/components/icons/icon"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { plural } from "@/data/derive"

/**
 * What the table groups by (Figma GroupMenu, `13:1460`): None, then every
 * fact, with how many groups it makes of the sections shown; the chosen
 * one ticked. A fact that makes one group stays, saying "1 group", so the
 * list is always whole (its count stays readable: a lighter grey fails
 * contrast, and the item still groups).
 */
export function GroupMenu({
  trigger,
  choices,
  chosen,
  onPick,
}: {
  /** What opens it: the Group button. */
  trigger: ReactElement
  /** The facts offered, each with how many groups it makes. */
  choices: readonly { key: string; label: string; groups: number }[]
  /** The fact grouped by; null for none. */
  chosen: string | null
  onPick: (key: string | null) => void
}) {
  const tick = <Icon name="check" className="ml-auto text-primary" />
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={trigger} />
      <DropdownMenuContent
        align="end"
        className="w-60 rounded-xl p-1.5 shadow-float"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel>Group sections by</DropdownMenuLabel>
          <DropdownMenuItem onClick={() => onPick(null)}>
            None
            {chosen === null && tick}
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          {choices.map((c) => (
            <DropdownMenuItem key={c.key} onClick={() => onPick(c.key)}>
              {c.label}
              <span className="ml-auto type-micro text-muted-foreground">
                {plural(c.groups, "group")}
              </span>
              {c.key === chosen ? (
                tick
              ) : (
                <span aria-hidden className="size-4" />
              )}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
