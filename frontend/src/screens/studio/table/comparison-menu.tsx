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
import type { Comparison } from "@/data/derive"

import { comparisonWords } from "./filter-facts"

/**
 * How a row compares (Figma ComparisonMenu, `13:1144`): the fact's own
 * comparisons, then the ones every fact has, the chosen one ticked.
 */
export function ComparisonMenu({
  trigger,
  groups,
  chosen,
  none,
  onPick,
}: {
  /** What opens it: the row's comparison. */
  trigger: ReactElement
  /** The comparisons offered, in their groups. */
  groups: readonly { group: string; comparisons: readonly Comparison[] }[]
  chosen: Comparison
  /** What no value of the fact says, where that is not Unknown. */
  none?: string
  onPick: (comparison: Comparison) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={trigger} />
      <DropdownMenuContent
        align="start"
        className="w-55 rounded-xl p-1.5 shadow-float"
      >
        {groups.map((g, i) => (
          <DropdownMenuGroup key={g.group}>
            {i > 0 && <DropdownMenuSeparator />}
            <DropdownMenuLabel>{g.group}</DropdownMenuLabel>
            {g.comparisons.map((c) => (
              <DropdownMenuItem key={c} onClick={() => onPick(c)}>
                {comparisonWords(c, { none })}
                {c === chosen && (
                  <Icon name="check" className="ml-auto text-primary" />
                )}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
