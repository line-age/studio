import githubDark from "./assets/github-dark.svg"
import githubLight from "./assets/github.svg"

/**
 * GitHub's mark (Figma `icon/github`), for the sign-in buttons only: white
 * on the dark button, dark on the outline one.
 */
export function GitHubMark({ on = "dark" }: { on?: "dark" | "light" }) {
  return (
    <img
      src={on === "dark" ? githubLight : githubDark}
      alt=""
      width={16}
      height={16}
      data-icon="inline-start"
    />
  )
}
