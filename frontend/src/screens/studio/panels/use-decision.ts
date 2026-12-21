import { useRef, useState } from "react"
import { toast } from "sonner"

import type { Change } from "@/data/changes"
import { actionKey, messageWords, WriteError } from "@/data/store/write"

import { useStudioData } from "../studio-data"
import { useWords } from "../words-context"

/**
 * Sends one decision to store: one key for its retries, never two sends at
 * once. Nothing shows as done until store says so: the card goes with the new
 * data, and a decision someone else made since is read again and said in a
 * toast. Any other failure comes back as `error`, and the buttons work again.
 * `send` says whether the decision was made and shown.
 */
export function useDecision() {
  const w = useWords()
  const { change, reload } = useStudioData()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const key = useRef(actionKey())
  // State disables the buttons on the next render; a second press in the
  // same moment must not send a second decision.
  const sending = useRef(false)
  const send = async (c: Change): Promise<boolean> => {
    if (sending.current) return false
    sending.current = true
    setBusy(true)
    setError(null)
    const done = () => {
      sending.current = false
      setBusy(false)
    }
    try {
      // Shown again: the card goes with the new data. Not shown again: the
      // screen says so, and the buttons come back.
      const shown = await change(c, key.current)
      // Done either way: a card that goes with the new data no longer cares, and
      // one still drawn (the data not read again yet) must not stay off.
      done()
      return shown
    } catch (e) {
      if (e instanceof WriteError && e.kind === "decided") {
        // Someone else decided it since this list was read: read it again,
        // so it is gone here too, and say why.
        toast(e.message)
        await reload()
        done()
        return false
      }
      setError(
        e instanceof WriteError
          ? messageWords(e, w)
          : e instanceof Error
            ? e.message
            : String(e)
      )
      done()
      return false
    }
  }
  return { busy, error, send }
}
