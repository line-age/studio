import { SquareIcon } from "lucide-react"
import { useId, useState, type ReactNode, type Ref } from "react"

import { Icon } from "@/components/icons/icon"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/**
 * The message box of the Agent panel (Figma Composer, `8:919`, in the soft
 * filled look it had before the redesign, the owner 2026-12-13): what the
 * Agent is looking at as chips, the message, then attach and send. No
 * example typeahead and no promise line (the owner, 2026-12-13).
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
  disabled = false,
  className,
}: {
  /** What the box says while empty. */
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
   * Shown, but not to be used: while the screen is still loading. The box,
   * attach and send are all off, so nothing typed is lost when it opens.
   */
  disabled?: boolean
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

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <form
        className="flex flex-col gap-3 rounded-2xl bg-muted p-3 transition-shadow duration-100 has-focus-visible:ring-2 has-focus-visible:ring-ring/30"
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
        <div className="flex">
          <textarea
            id={id}
            ref={inputRef}
            name="message"
            rows={1}
            autoComplete="off"
            disabled={disabled}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            // Enter sends, Shift+Enter starts a new line. Not while an input
            // method is still composing a character.
            onKeyDown={(event) => {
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
            placeholder={placeholder}
            className="field-sizing-content max-h-40 min-h-10 w-full resize-none bg-transparent type-ui-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
          />
        </div>
        <div className="flex items-center gap-2">
          {(onAttach || disabled) && (
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Attach a section"
              className="rounded-full"
              disabled={disabled}
              onClick={onAttach}
            >
              <Icon name="plus" />
            </Button>
          )}
          <span className="flex-1" />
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
