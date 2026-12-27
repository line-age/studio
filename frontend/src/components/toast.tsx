import { toast } from "sonner"

/*
 * The four toasts of the redesign (Figma Toast, `21:2368`). A toast is only
 * for something a person did by hand; one shows at a time (the Toaster
 * replaces it) and it never names the store.
 */

/** Done: what changed, with Undo when it can be undone. Gone after 5 s. */
export function toastDone(message: string, undo?: () => void) {
  return toast.success(
    message,
    undo ? { action: { label: "Undo", onClick: undo } } : undefined
  )
}

/**
 * Done and kept: a value replaced, whose earlier value stays in History.
 * No Undo: the correction is the record.
 */
export function toastKept(message: string, detail: string) {
  return toast.success(message, { description: detail })
}

/**
 * Failed: nothing was changed, and why. It stays until closed, with Try
 * again when the same thing can be sent again.
 */
export function toastFailed(
  title: string,
  reason?: string,
  retry?: () => void,
  /** Closed with neither: for what cannot go on without a retry. */
  closed?: () => void
) {
  return toast.error(title, {
    description: reason,
    duration: Infinity,
    action: retry ? { label: "Try again", onClick: retry } : undefined,
    onDismiss: closed,
  })
}

/** Plain: a short notice with nothing to undo ("Link copied"). */
export function toastPlain(message: string) {
  return toast(message)
}
