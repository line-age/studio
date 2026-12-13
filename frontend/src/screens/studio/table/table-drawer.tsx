import { Icon } from "@/components/icons/icon"
import { IconButton } from "@/components/icon-button"

/**
 * The table under the map (Figma Table, `6:686`), 300 high. Its bar ends
 * with Close; the toggle on the map bar opens it again.
 */
export function TableDrawer({ onClose }: { onClose: () => void }) {
  return (
    <div className="flex h-9 shrink-0 items-center justify-end border-b px-1.5">
      <IconButton label="Close the table" onClick={onClose} className="size-6">
        <Icon name="close" className="size-4" />
      </IconButton>
    </div>
  )
}
