import { toastDone, toastFailed, toastPlain } from "@/components/toast"
import { GAS_WORDS, type NetworkWords } from "@/data/network-words"
import { NOT_SAVED, reasonWords, WriteError } from "@/data/store/write"

/** Why a save failed: a title and the reason in plain words. */
interface SaveFailure {
  title: string
  reason: string
}

/** Why a save failed, in words a person reads. */
function failureOf(error: unknown, w: NetworkWords = GAS_WORDS): SaveFailure {
  if (error instanceof WriteError) {
    const reason = reasonWords(error.kind, w)
    return {
      title: NOT_SAVED,
      reason: error.detail ? `${reason} ${error.detail}` : reason,
    }
  }
  const message = error instanceof Error ? error.message : String(error)
  return {
    title: NOT_SAVED,
    reason: message.replace(/\s*Nothing was changed\.\s*/, " ").trim(),
  }
}

/**
 * The toast for a saved change, with Undo. Undo says when it worked too, so
 * a person knows the change is gone ("Undone: …"), or why it did not.
 */
export function toastSaved(
  saved: string,
  undo?: () => Promise<void>,
  w: NetworkWords = GAS_WORDS
) {
  toastDone(
    saved,
    undo
      ? () => {
          undo().then(
            () => toastPlain(`Undone: ${saved}`),
            (error: unknown) => {
              const failure = failureOf(error, w)
              toastFailed(failure.title, failure.reason)
            }
          )
        }
      : undefined
  )
}
