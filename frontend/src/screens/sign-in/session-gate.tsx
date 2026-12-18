import {
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react"

import { AppMarkTile } from "@/components/app-mark-tile"
import { LoadBar } from "@/components/load-bar"
import { dataSource } from "@/data/load-network"
import { SessionContext } from "@/data/session-context"
import {
  currentView,
  initialSession,
  isSignedOut,
  loadSession,
  signInHasEnded,
  subscribeSignInEnded,
  type Session,
} from "@/data/session"

import { SignInAgain } from "./sign-in-again"
import { SignInScreen } from "./sign-in-screen"

/**
 * What decides whether Studio opens. On the sample it always does. On
 * store's data it asks who is using it first: signed in (or, locally, Local
 * developer) opens Studio; anything else is the sign-in page, so nothing of
 * store's shows before a sign-in. A sign-in ending while signed in (a 401,
 * or a read refused with 403) raises "Sign in again" over the screen. Locally
 * there is no gate to sign in again through, so a refusal there shows only
 * where the request failed.
 */
export function SessionGate({
  children,
  pending,
  load = loadSession,
}: {
  /** Studio, shown once there is a session. */
  children: ReactNode
  /**
   * What shows while the session is asked for: Studio's frame as it loads,
   * with nothing of store's in it. Without it, only the load bar.
   */
  pending?: ReactNode
  /** Who is using Studio. Tests pass their own. */
  load?: () => Promise<Session>
}) {
  // Known at once, with nobody to ask: the sample, and what the gate said in
  // the address after a sign-in that did not end in a session.
  const [session, setSession] = useState<Session | null>(() =>
    initialSession(dataSource(), window.location.search)
  )
  const ended = useSyncExternalStore(subscribeSignInEnded, signInHasEnded)

  // Once read, the gate's words leave the address; the view stays.
  useEffect(() => {
    const { pathname, search } = window.location
    const view = currentView()
    if (view !== pathname + search) {
      window.history.replaceState(window.history.state, "", view)
    }
  }, [])

  useEffect(() => {
    if (session) return
    let live = true
    // load() never throws: a gate that does not answer is a session too.
    void load().then((found) => live && setSession(found))
    return () => {
      live = false
    }
    // Asked once, when Studio opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!session) {
    if (pending) return pending
    return (
      <div className="relative flex h-window items-center justify-center">
        <LoadBar loading />
        {/* Before anyone is known: the mark alone, moving, and its word. */}
        <div role="status" className="flex flex-col items-center gap-3">
          <AppMarkTile size="default" state="thinking" />
          <span className="type-label text-muted-foreground">
            Opening Lineage Studio
          </span>
        </div>
      </div>
    )
  }
  if (isSignedOut(session)) return <SignInScreen session={session} />
  return (
    <SessionContext value={session}>
      {children}
      <SignInAgain open={ended && session.kind === "signed-in"} />
    </SessionContext>
  )
}
