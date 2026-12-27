import { emptyWords } from "@/components/empty-words"
import { Icon, type IconName } from "@/components/icons/icon"
import { popupSurface } from "@/components/ui/popup-box"
import { cn } from "@/lib/utils"

export interface MentionOption<T> {
  key: string
  icon: IconName
  label: string
  meta?: string
  pick: { name: string; item: T } | (() => void)
}

export interface MentionGroup<T> {
  name: string
  options: readonly MentionOption<T>[]
}

export const optionId = (menu: string, key: string) => `${menu}-${key}`

export function MentionMenu<T>({
  id,
  groups,
  query,
  active,
  onPoint,
  onPick,
}: {
  id: string
  groups: readonly MentionGroup<T>[]
  query: string
  active?: string
  onPoint: (key: string) => void
  onPick: (option: MentionOption<T>) => void
}) {
  return (
    <div
      onMouseDown={(event) => event.preventDefault()}
      className={cn(
        popupSurface,
        "absolute inset-x-0 bottom-full z-20 mb-1 max-h-72 animate-in overflow-y-auto p-1.5 duration-150 ease-out fade-in-0 slide-in-from-bottom-1"
      )}
    >
      <p role="status" className="sr-only">
        {groups.length === 0
          ? emptyWords.noMatches(query)
          : `${groups.reduce((n, g) => n + g.options.length, 0)} to pick from`}
      </p>
      {groups.length === 0 ? (
        <p aria-hidden className="px-2 py-1.5 type-label text-muted-foreground">
          {emptyWords.noMatches(query)}
        </p>
      ) : (
        <div id={id} role="listbox" aria-label="Things to name">
          {groups.map((group) => (
            <div key={group.name} role="group" aria-label={group.name}>
              <p
                aria-hidden
                className="px-1.75 pt-1.5 pb-0.5 type-meta text-muted-foreground"
              >
                {group.name}
              </p>
              {group.options.map((option) => (
                <div
                  key={option.key}
                  id={optionId(id, option.key)}
                  role="option"
                  aria-selected={option.key === active}
                  onPointerMove={() => onPoint(option.key)}
                  onClick={() => onPick(option)}
                  className={cn(
                    "flex h-6.5 cursor-default items-center gap-1.75 rounded-md px-1.75",
                    option.key === active && "bg-hover"
                  )}
                >
                  <Icon name={option.icon} className="text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate type-label text-strong-foreground">
                    {option.label}
                  </span>
                  {option.meta && (
                    <span className="max-w-1/2 shrink-0 truncate type-label text-muted-foreground">
                      {option.meta}
                    </span>
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
