import { SquareIcon } from "lucide-react"
import {
  useEffect,
  useEffectEvent,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type Ref,
} from "react"

import { Icon } from "@/components/icons/icon"
import {
  MentionMenu,
  optionId,
  type MentionGroup,
  type MentionOption,
} from "@/components/mention-menu"
import { Button } from "@/components/ui/button"
import {
  afterEdit,
  closedUp,
  mentionAt,
  segmentsOf,
  tagToDelete,
  withTag,
  type LostTag,
  type Tag,
} from "@/lib/tagged-text"
import { cn } from "@/lib/utils"

interface Written<T> {
  message: string
  tags: readonly Tag<T>[]
  lost: readonly LostTag<T>[]
}

/**
 * The message box of the Agent panel (Figma Composer, `8:919`, in the soft
 * filled look it had before the redesign, the owner 2026-12-13): the message,
 * then send; what goes along is the card's above it. No
 * example typeahead and no promise line (the owner, 2026-12-13).
 * "@" or "#" at the start of a word looks for a thing to name in the message:
 * a pick stays in the words as a tag. While the Agent works, send is Stop (a
 * filled square).
 */
export function Composer<T>({
  placeholder,
  onSend,
  onStop,
  mentions,
  onTagged,
  onWritten,
  inputRef,
  draft,
  disabled = false,
  className,
}: {
  /** What the box says while empty. */
  placeholder: string
  /** Returns false when the message was not taken; the words stay in the box. */
  onSend?: (message: string, tags: Tag<T>[]) => boolean | void
  /** Given while the Agent works: the send button stops it instead. */
  onStop?: () => void
  mentions?: (query: string) => MentionGroup<T>[]
  onTagged?: (tagged: boolean) => void
  /** What the box holds, each time it changes. */
  onWritten?: (message: string, tags: readonly Tag<T>[]) => void
  /** The message box, for moving the cursor into it. */
  inputRef?: Ref<HTMLTextAreaElement | null>
  /**
   * Words to put in the message box, such as a starter question. A new
   * `nonce` puts them in again; the person can change them before sending.
   */
  draft?: { text: string; tags?: readonly Tag<T>[]; nonce: number }
  /**
   * Shown, but not to be used: while the screen is still loading. The box
   * and send are off, so nothing typed is lost when it opens.
   */
  disabled?: boolean
  className?: string
}) {
  const id = useId()
  const menu = useId()
  const box = useRef<HTMLTextAreaElement>(null)
  useImperativeHandle<HTMLTextAreaElement | null, HTMLTextAreaElement | null>(
    inputRef,
    () => box.current
  )
  const [{ message, tags, lost }, setWritten] = useState<Written<T>>({
    message: draft?.text ?? "",
    tags: draft?.tags ?? [],
    lost: [],
  })
  const [caret, setCaret] = useState(0)
  const [moveTo, setMoveTo] = useState<{ caret: number } | null>(null)
  const [closedAt, setClosedAt] = useState<number | null>(null)
  const [focused, setFocused] = useState(false)
  const [pointed, setPointed] = useState<string>()
  const [drafted, setDrafted] = useState(draft?.nonce)
  // A new draft replaces what is in the box (React's "adjust state on a prop
  // change" pattern: set during render, no effect).
  if (draft && draft.nonce !== drafted) {
    setDrafted(draft.nonce)
    setWritten({ message: draft.text, tags: draft.tags ?? [], lost: [] })
    setClosedAt(null)
  }
  useLayoutEffect(() => {
    if (moveTo) box.current?.setSelectionRange(moveTo.caret, moveTo.caret)
  }, [moveTo])
  const tagged = tags.length > 0
  useEffect(() => onTagged?.(tagged), [onTagged, tagged])
  const tell = useEffectEvent(() => onWritten?.(message, tags))
  useEffect(() => tell(), [message, tags])

  const empty = message.trim().length === 0
  const mention = mentions && focused ? mentionAt(message, caret, tags) : null
  const found = mention && mentions ? mentions(mention.query.trim()) : []
  const open =
    mention !== null &&
    mention.start !== closedAt &&
    (found.length > 0 || /^\S+$/.test(mention.query))
  const options = open ? found.flatMap((group) => group.options) : []
  const active = options.find((o) => o.key === pointed) ?? options[0]

  const write = (next: Omit<Written<T>, "lost">, at: number) => {
    setWritten({ lost, ...next })
    setCaret(at)
    setMoveTo({ caret: at })
  }
  const without = (from: number, to: number) => {
    const next = message.slice(0, from) + message.slice(to)
    write(
      { message: next, ...afterEdit(message, next, from, tags, lost) },
      from
    )
  }
  const pick = (option: MentionOption<T>) => {
    if (!mention) return
    setPointed(undefined)
    if (typeof option.pick === "function") {
      without(mention.start, caret)
      option.pick()
      return
    }
    const written = withTag(message, tags, {
      from: mention.start,
      to: caret,
      ...option.pick,
    })
    write({ message: written.text, tags: written.tags }, written.caret)
  }
  const inMenu = (event: KeyboardEvent): boolean => {
    if (event.key === "Escape") {
      setClosedAt(mention?.start ?? null)
      return true
    }
    if (!active) return false
    if (event.shiftKey) return false
    if (event.key === "Enter" || event.key === "Tab") {
      pick(active)
      return true
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (!step) return false
    const at = options.indexOf(active) + step + options.length
    const next = options[at % options.length]
    setPointed(next.key)
    document
      .getElementById(optionId(menu, next.key))
      ?.scrollIntoView?.({ block: "nearest" })
    return true
  }
  const onTag = (event: KeyboardEvent<HTMLTextAreaElement>): boolean => {
    const { key, currentTarget: at } = event
    if (key !== "Backspace" && key !== "Delete") return false
    if (at.selectionStart !== at.selectionEnd) return false
    const tag = tagToDelete(tags, at.selectionStart, key)
    if (!tag) return false
    without(tag.start, tag.end)
    return true
  }

  return (
    <div className={cn("relative flex flex-col gap-1.5", className)}>
      {open && (
        <MentionMenu
          id={menu}
          groups={found}
          query={mention.query}
          active={active?.key}
          onPoint={setPointed}
          onPick={pick}
        />
      )}
      <form
        className="flex flex-col gap-3 rounded-2xl bg-muted p-3 transition-shadow duration-100 has-focus-visible:ring-2 has-focus-visible:ring-ring/30"
        onSubmit={(event) => {
          event.preventDefault()
          if (empty || !onSend) return
          if (onSend(message, [...tags]) === false) return
          setWritten({ message: "", tags: [], lost: [] })
          setClosedAt(null)
        }}
      >
        <label htmlFor={id} className="sr-only">
          Message to the Agent
        </label>
        <div className="flex items-end gap-2">
          <div className="relative max-h-40 min-w-0 flex-1 overflow-y-auto">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-0 py-1.75 type-ui-sm break-words whitespace-pre-wrap text-transparent"
            >
              {segmentsOf(message, tags).map(({ text, tag }, i) =>
                tag ? (
                  <span
                    key={i}
                    data-tag
                    className="rounded-md bg-card box-decoration-clone ring-1 ring-border"
                  >
                    {text}
                  </span>
                ) : (
                  text
                )
              )}
            </div>
            <textarea
              id={id}
              ref={box}
              name="message"
              rows={1}
              autoComplete="off"
              aria-autocomplete={mentions ? "list" : undefined}
              aria-haspopup={mentions ? "listbox" : undefined}
              aria-controls={options.length > 0 ? menu : undefined}
              aria-activedescendant={
                active ? optionId(menu, active.key) : undefined
              }
              disabled={disabled}
              value={message}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
              onChange={(event) => {
                const { value: typed, selectionStart } = event.target
                const value = closedUp(message, typed, selectionStart, tags)
                const at = selectionStart - (typed.length - value.length)
                setWritten({
                  message: value,
                  ...afterEdit(message, value, at, tags, lost),
                })
                setCaret(at)
                if (value !== typed) setMoveTo({ caret: at })
                setPointed(undefined)
                if (closedAt !== null && !/[@#]/.test(value.charAt(closedAt)))
                  setClosedAt(null)
              }}
              // Enter sends, Shift+Enter starts a new line. Not while an input
              // method is still composing a character.
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) return
                if ((open && inMenu(event)) || onTag(event)) {
                  event.preventDefault()
                  event.stopPropagation()
                  return
                }
                if (event.key !== "Enter" || event.shiftKey) return
                event.preventDefault()
                event.currentTarget.form?.requestSubmit()
              }}
              placeholder={placeholder}
              className="relative block field-sizing-content min-h-8 w-full min-w-0 resize-none overflow-hidden bg-transparent py-1.75 type-ui-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
            />
          </div>
          {onStop ? (
            <Button
              type="button"
              size="icon"
              aria-label="Stop"
              className="rounded-full"
              onClick={onStop}
            >
              <SquareIcon className="size-3 fill-current" />
            </Button>
          ) : (
            <Button
              type="submit"
              size="icon"
              aria-label="Send"
              disabled={empty || disabled}
              className="rounded-full"
            >
              <Icon name="arrow-up" />
            </Button>
          )}
        </div>
      </form>
    </div>
  )
}
