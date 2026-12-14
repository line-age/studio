import { useEffect, useState } from "react"

import { AppMarkTile } from "@/components/app-mark-tile"
import { LoadBar } from "@/components/load-bar"
import { Button } from "@/components/ui/button"
import { signInUrl, type SignedOut, type SignInFailure } from "@/data/session"

import { DevelopedBy } from "./developed-by"
import { GitHubMark } from "./github-mark"
import { MarketingSide } from "./marketing-side"
import { SignInCard } from "./sign-in-card"
import { SignInMessage } from "./sign-in-message"

/**
 * The sign-in page (Figma "Signing in", `24:2744`; Plan `32:747`): one page
 * split in two, the form on the left and a dark view of Studio at work on the
 * right. What a person sees before Studio shows any of store's data. Four
 * states, each with one button: signed out (`24:2654`), signing in once the
 * button is pressed (`24:2679`), not in a team (`24:2702`) and a sign-in
 * that failed (`24:2725`). The right side is the same in all four. GitHub
 * asks for the password; Studio never sees it.
 */

const HEADING = "Sign in to Lineage Studio"
const DESCRIPTION =
  "Review traced pipelines, attach cited facts and decide on what the Agent proposes." // words: shown before any network is chosen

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
    <main className="flex h-window min-h-0 bg-background">
      <div className="flex min-w-0 flex-col justify-between overflow-y-auto px-20 py-10 max-lg:flex-1 max-sm:px-6 lg:w-130 lg:shrink-0">
        <p className="flex items-center gap-2 type-title text-strong-foreground">
          <AppMarkTile size="default" />
          Lineage Studio
        </p>
        <SignInCard heading={HEADING} description={DESCRIPTION}>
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
            <>
              <Button
                size="lg"
                className={`${DARK} self-start`}
                onClick={() => signIn()}
              >
                <GitHubMark />
                Continue with GitHub
              </Button>
              <p className="type-label text-muted-foreground">
                Only members of the team can open Studio. Nothing of the network
                shows before you are in.
              </p>
            </>
          )}
        </SignInCard>
        <DevelopedBy />
      </div>
      <MarketingSide />
    </main>
  )
}

/** Signing in: the mark grows, the bar runs, no button to press twice. */
function Signing() {
  return (
    <>
      <p
        role="status"
        className="flex h-control-lg items-center gap-2.5 type-body-strong text-strong-foreground"
      >
        <AppMarkTile size="default" state="grow" />
        Signing in..
      </p>
      <LoadBar loading className="static h-0.5 bg-border-subtle" />
      <p className="type-label text-muted-foreground">
        Waiting for GitHub. This takes a few seconds.
      </p>
    </>
  )
}
