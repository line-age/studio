import { Icon } from "@/components/icons/icon"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/**
 * The "more" (⋮) at a row's right, so its menu can be found by looking: it
 * opens the same menu as a right-click on the row (plan 008, A4; Figma
 * IconButton ghost xs in TreeItem 61:223 and ListRow 651:28422). Shown on
 * the row's hover and focus, always where nothing can hover (touch). At rest it takes no
 * room, so a narrow row's value is not cut for it; on hover what is at the
 * right moves over, as in Figma. Skipped by Tab, as the row's box and chevron are:
 * from the keyboard the row's menu key or Shift+F10 opens the menu.
 * The row needs the `group/row` class.
 */
export function MoreButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-haspopup="menu"
      tabIndex={-1}
      data-more=""
      // Focus stays on the row; the menu returns it there.
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => {
        event.stopPropagation()
        const box = event.currentTarget.getBoundingClientRect()
        // Bubbles to the row, whose context menu opens under the button.
        event.currentTarget.dispatchEvent(
          new MouseEvent("contextmenu", {
            bubbles: true,
            cancelable: true,
            clientX: box.left,
            clientY: box.bottom,
          })
        )
      }}
      className={cn(
        buttonVariants({ variant: "ghost", size: "icon-xs" }),
        "-mr-1.5 hidden shrink-0 cursor-default text-muted-foreground group-hover/row:inline-flex group-focus-visible/row:inline-flex group-data-[menu-target]/row:inline-flex [@media(hover:none)]:inline-flex"
      )}
    >
      <Icon name="more" className="size-3.5" />
    </button>
  )
}
