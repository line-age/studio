import { useEffect, useState } from "react"

import { AppMarkTile } from "@/components/app-mark-tile"
import { LoadBar } from "@/components/load-bar"
import { Button } from "@/components/ui/button"
import { signInUrl, type SignedOut, type SignInFailure } from "@/data/session"

import { DevelopedBy } from "./developed-by"
import { GitHubMark } from "./github-mark"
import { SignInBackdrop } from "./sign-in-backdrop"
import { SignInCard } from "./sign-in-card"
import { SignInMessage } from "./sign-in-message"

/**
 * The sign-in page (Figma "Signing in", `24:2744`; sketch `304:2085`): one
 * card in the middle of Studio's map, on which an invented network grows by
 * the year. What a person sees before Studio shows any of store's data. Four
 * states, each with one button: signed out, signing in once the button is
 * pressed, not in a team and a sign-in that failed. The map behind is the
 * same in all four. GitHub asks for the password; Studio never sees it.
 */

const HEADING = "Lineage Studio"
const DESCRIPTION = "Sign in with your GitHub account to continue."

/** The press that leaves for GitHub: dark, with GitHub's mark. */
const DARK =
  "h-control-lg gap-2 px-3.5 bg-dark text-primary-foreground hover:bg-dark-raised active:bg-dark-raised"

/** What a failed sign-in says, by what did not answer. */
const FAILED = {
  github: "GitHub did not answer.",
  unreachable: "Studio's sign-in did not answer.",
} satisfies Record<SignInFailure, string>

export function SignInScreen({
  session,
  go = (url) => window.location.assign(url),
}: {
  /** Signed out (perhaps after a failure), or signed in to GitHub but in no team. */
  session: SignedOut
  /** Leaves for GitHub. Tests pass their own. */
  go?: (url: string) => void
}) {
  const [signing, setSigning] = useState(false)
  // Back from GitHub without signing in, the browser may show this page as it
  // was left, still signing in. It starts over instead.
  useEffect(() => {
    const shown = (event: PageTransitionEvent) => {
      if (event.persisted) setSigning(false)
    }
    window.addEventListener("pageshow", shown)
    return () => window.removeEventListener("pageshow", shown)
  }, [])
  const signIn = (chooseAccount = false) => {
    setSigning(true)
    go(signInUrl({ chooseAccount }))
  }
  return (
    <main className="relative flex h-window min-h-0 items-center justify-center overflow-y-auto bg-map-basemap p-6">
      <SignInBackdrop />
      <div className="relative flex w-100 max-w-full flex-col gap-6 rounded-2xl border border-border-subtle bg-card px-10 pt-10 pb-6 shadow-float">
        <SignInCard
          className="w-full"
          mark={
            <AppMarkTile
              size="default"
              state={signing ? "thinking" : "still"}
            />
          }
          heading={HEADING}
          description={DESCRIPTION}
        >
          {signing ? (
            <Signing />
          ) : session.kind === "not-in-team" ? (
            <>
              <SignInMessage
                title={`${session.login} is not in a team that can open Studio.`}
              >
                Ask an owner of the project to add you, then sign in again.
              </SignInMessage>
              <Button
                variant="outline"
                size="lg"
                className="h-control-lg gap-2 self-start px-3.5"
                onClick={() => signIn(true)}
              >
                <GitHubMark on="light" />
                Use another account
              </Button>
            </>
          ) : session.failure ? (
            <>
              <SignInMessage title={FAILED[session.failure]} alert>
                You are not signed in. Nothing was changed.
              </SignInMessage>
              <Button
                size="lg"
                className={`${DARK} self-start`}
                onClick={() => signIn()}
              >
                <GitHubMark />
                Try again
              </Button>
            </>
          ) : (
            <Button
              size="lg"
              className={`${DARK} self-start`}
              onClick={() => signIn()}
            >
              <GitHubMark />
              Continue with GitHub
            </Button>
          )}
        </SignInCard>
        <div className="border-t border-border-subtle pt-5">
          <DevelopedBy />
        </div>
      </div>
    </main>
  )
}

/** Signing in: the mark grows, the bar runs, no button to press twice. */
function Signing() {
  return (
    <>
      <p
        role="status"
        className="flex h-control-lg items-center type-body-strong text-strong-foreground"
      >
        Signing in..
      </p>
      <LoadBar loading looping className="static h-0.5 bg-border-subtle" />
      <p className="type-label text-muted-foreground">
        Waiting for GitHub. This takes a few seconds.
      </p>
    </>
  )
}
