import { SquareIcon } from "lucide-react"
import { useId, useState, type ReactNode, type Ref } from "react"

import { Icon } from "@/components/icons/icon"
import { Button } from "@/components/ui/button"
import { Kbd } from "@/components/ui/kbd"
import { cn } from "@/lib/utils"

import { useTypedPlaceholder } from "./use-typed-placeholder"

/**
 * The message box of the Agent panel (Figma Composer, `8:919`): what the
 * Agent is looking at as chips, the message, then the promise line and send.
 * "@" or "#" at the start of a word picks a section to attach. While the
 * Agent works, send is Stop (a filled square).
 */
export function Composer({
  placeholder,
  onSend,
  onStop,
  onAttach,
  attachments,
  picker,
  inputRef,
  draft,
  examples = [],
  promise = "Changes nothing until you approve",
  className,
}: {
  /** What the box says while empty; a screen reader hears this, never an example. */
  placeholder: string
  /** Returns false when the message was not taken; the words stay in the box. */
  onSend?: (message: string) => boolean | void
  /** Given while the Agent works: the send button stops it instead. */
  onStop?: () => void
  /** The attach button, and "#" typed at the start of a word. */
  onAttach?: () => void
  /** What attach opens, shown above the message while it is open. */
  picker?: ReactNode
  /** Attachment chips for the message being written, shown above it. */
  attachments?: ReactNode
  /** The message box, for moving the cursor into it. */
  inputRef?: Ref<HTMLTextAreaElement>
  /**
   * Words to put in the message box, such as a starter question. A new
   * `nonce` puts them in again; the person can change them before sending.
   */
  draft?: { text: string; nonce: number }
  /**
   * Examples the empty box writes as its placeholder, one at a time (Figma
   * board E). Tab takes the one showing; typing anything stops them for good.
   */
  examples?: readonly string[]
  /** The promise line at the foot. */
  promise?: string
  className?: string
}) {
  const id = useId()
  const [message, setMessage] = useState(draft?.text ?? "")
  const [drafted, setDrafted] = useState(draft?.nonce)
  // A new draft replaces what is in the box (React's "adjust state on a prop
  // change" pattern: set during render, no effect).
  if (draft && draft.nonce !== drafted) {
    setDrafted(draft.nonce)
    setMessage(draft.text)
  }
  const empty = message.trim().length === 0
  // Once the person types, the examples stop for good in this box.
  const [touched, setTouched] = useState(false)
  const typed = useTypedPlaceholder(examples, message === "" && !touched)

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <form
        className="flex flex-col gap-2.5 rounded-lg border border-border bg-input p-2.5 transition-shadow duration-100 has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
        onSubmit={(event) => {
          event.preventDefault()
          if (empty || !onSend) return
          if (onSend(message) === false) return
          setMessage("")
        }}
      >
        {attachments && (
          <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
            {attachments}
          </div>
        )}
        {picker}
        <label htmlFor={id} className="sr-only">
          Message to the Agent
        </label>
        <div className="relative flex">
          <textarea
            id={id}
            ref={inputRef}
            name="message"
            rows={1}
            autoComplete="off"
            value={message}
            onChange={(event) => {
              setTouched(true)
              setMessage(event.target.value)
            }}
            // Enter sends, Shift+Enter starts a new line. Not while an input
            // method is still composing a character.
            onKeyDown={(event) => {
              // Tab in the empty box takes the example showing, as the person's
              // own words to edit or send. With text in the box it moves focus.
              if (
                event.key === "Tab" &&
                !event.shiftKey &&
                typed &&
                message === ""
              ) {
                event.preventDefault()
                setTouched(true)
                setMessage(typed.full)
                return
              }
              // "@" or "#" at the start of a word picks a section to attach,
              // as the placeholder says. Elsewhere it is just a character.
              if ((event.key === "#" || event.key === "@") && onAttach) {
                const box = event.currentTarget
                const before = box.value.slice(0, box.selectionStart)
                if (before === "" || /\s$/.test(before)) {
                  event.preventDefault()
                  onAttach()
                  return
                }
              }
              if (
                event.key !== "Enter" ||
                event.shiftKey ||
                event.nativeEvent.isComposing
              )
                return
              event.preventDefault()
              event.currentTarget.form?.requestSubmit()
            }}
            placeholder={typed ? "" : placeholder}
            aria-placeholder={placeholder}
            aria-describedby={typed ? `${id}-tab` : undefined}
            className="field-sizing-content max-h-40 min-h-12 w-full resize-none bg-transparent type-body outline-none placeholder:text-muted-foreground"
          />
          {typed && (
            // The example being written. A screen reader hears the plain
            // placeholder once, never each letter.
            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-0 truncate type-body text-muted-foreground"
            >
              {typed.shown}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <p className="min-w-0 flex-1 truncate type-label text-muted-foreground">
            {promise}
          </p>
          {onStop ? (
            <Button
              type="button"
              variant="outline"
              aria-label="Stop"
              className="w-7 px-0"
              onClick={onStop}
            >
              <SquareIcon className="size-2.5 fill-current" />
            </Button>
          ) : (
            <Button
              type="submit"
              variant="outline"
              aria-label="Send"
              disabled={empty}
              className="w-7 px-0 disabled:text-muted-foreground disabled:opacity-100"
            >
              <Icon name="arrow-right" className="size-4" />
            </Button>
          )}
        </div>
      </form>
      {typed && (
        <p
          id={`${id}-tab`}
          className="flex items-center gap-1.5 px-1 type-label text-muted-foreground"
        >
          <Kbd>Tab</Kbd> to use this example
        </p>
      )}
    </div>
  )
}
