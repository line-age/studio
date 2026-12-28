# AGENTS.md: Lineage Studio

The review app of Lineage, in three parts that are built and checked apart. Each has its
own `AGENTS.md`, which wins over this file for anything inside its directory. Read it
before working there.

| Directory   | What it is                                                          | Its rules            |
| ----------- | ------------------------------------------------------------------- | -------------------- |
| `frontend/` | The React app: the Studio screen and sign-in                        | `frontend/AGENTS.md` |
| `agent/`    | The service that answers the chat; its search, cite, runs inside it | `agent/AGENTS.md`    |
| `backend/`  | The front door: GitHub sign-in, the session, passing requests on    | `backend/AGENTS.md`  |

Outside them: `compose*.yaml` (a local stack; on a local store it needs the token
`frontend/scripts/local-token.sh` makes) and `.github/` (one workflow per part, the pull
request template and the README's recording).

## Rules that hold in every part

- **This repo is public.** Code, tests, fixtures, screenshots, commits and pull requests
  hold invented data only. Never a real section, company, source, map, person, login,
  token, host or cluster name. Data read from a store stays on the machine.
- **No key or token** in code, a log, a test or a commit.
- **No citation, no claim.** Unknown stays Unknown; nothing fills a gap with a guess. The
  AI only proposes; a person decides.
- **`main` takes a change only through a pull request whose checks all pass.** Run the
  part's whole check before pushing; its `AGENTS.md` names the command.
- A pull request follows `.github/pull_request_template.md`. A change that reshapes code
  is a refactoring commit first ("Refactor: ..."), then the change.
- Label a pull request `enhancement` (something new) or `bug` (a fix); release notes are grouped
  by it. Versions and releases: `RELEASING.md`.
- No em-dashes or en-dashes as separators.
