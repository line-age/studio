import { Icon } from "@/components/icons/icon"
import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { cn } from "@/lib/utils"

import { useStudio } from "../studio-store"
import { FilterBuilder } from "./filter-builder"
import { useFilterCount } from "./use-shown-sections"

/**
 * The table bar's Filter, and the filter it opens. Open from here, from the
 * map bar's Filter or from the Agent (`filtersOpen`); "Filter · n" while n
 * filters are on.
 */
export function FilterButton() {
  const filterCount = useFilterCount()
  const filtersOpen = useStudio((s) => s.filtersOpen)
  const setFiltersOpen = useStudio((s) => s.setFiltersOpen)
  return (
    <Popover open={filtersOpen} onOpenChange={setFiltersOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            className={cn(filterCount > 0 && "text-primary")}
          >
            <Icon name="filter" />
            <span className="sr-only @lg/table-bar:not-sr-only">
              {filterCount > 0 ? `Filter · ${filterCount}` : "Filter"}
            </span>
            {filterCount > 0 && (
              <span aria-hidden className="@lg/table-bar:hidden">
                {filterCount}
              </span>
            )}
          </Button>
        }
      />
      <PopoverContent
        aria-label="Filter"
        align="end"
        className="w-151 gap-2 rounded-xl px-3 py-2.5 shadow-float"
      >
        <FilterBuilder />
      </PopoverContent>
    </Popover>
  )
}
