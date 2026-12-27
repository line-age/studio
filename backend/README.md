# The backend

Signs a person in to Studio with GitHub and stands in front of it. Every request comes
through the backend:

| Path | What the backend does |
| --- | --- |
| `/auth/login?next=<path>` | Sends the person to GitHub (`account=choose` asks GitHub for its account picker), then back to `next`, a path on Studio only. |
| `/auth/callback` | GitHub's return. Asks store's `GET /me` with the new token: store alone decides who may sign in (`LINEAGE_GITHUB_TEAMS`). |
| `/auth/me` | The signed-in person's name and GitHub login, or 401. |
| `POST /auth/logout` | Ends the session and asks GitHub to revoke the token. |
| `/store/*` | Passed to store with the person's token added. Store's answers, refusals included, come back unchanged. |
| `/agent/*` | Passed to the Agent with a session only, carrying no identity: the Agent reads store with its own token. |
| `/scans/*` | Passed to where the map scans' tiles are kept, with a session only, carrying no identity. |
| `/healthz` | For probes. |
| anything else | Studio's pages, from the frontend's nginx. |

A sign-in that does not end in a session comes back to Studio as
`?sign_in=not_in_team&login=<login>` (store said no) or `?sign_in=failed`. Cancel on
GitHub's page comes back with nothing added.

Built on ASP.NET Core: GitHub sign-in with the
[`AspNet.Security.OAuth.GitHub`](https://github.com/aspnet-contrib/AspNet.Security.OAuth.Providers)
provider, cookie authentication, and [YARP](https://github.com/dotnet/yarp) for the
proxy. How it is built and the rules for working on it: [`AGENTS.md`](AGENTS.md).

## The session

One cookie, `studio_session`, that the page cannot read (HttpOnly, SameSite Lax, Secure
on https). The person's GitHub token is inside it, encrypted with ASP.NET Core Data
Protection, so the backend keeps nothing between requests. A sign-in lasts seven days from
the moment of signing in; use does not extend it.

A request that changes something (anything but GET and HEAD) to `/store`, `/agent` or
`/auth/logout` needs `X-Studio: 1` and an `Origin` of Studio's own address, or it is
refused with 403. Studio's `studioFetch` sends both.

**What Sign out cannot do at once.** Store remembers a token it has checked for
`LINEAGE_AUTH_CACHE_SECONDS` (300 by default). A copy of the cookie taken before Sign out,
or a person removed from the team, can still read store until that runs out. Deleting the
key ring (below) signs everyone out at once.

## The key ring

Data Protection keeps its keys in the folder `DataProtection__Path` names (`/keys` in the
image). Every copy of the backend must read the same folder, and it must outlive a
restart, or every person is signed out. On this machine Compose keeps it in a volume. On a
cluster it is a volume shared by the replicas; the keys are written unencrypted, so the
folder is readable by the backend only.

## Settings

Every setting comes from the environment in a container (two underscores between the
section and the name) or from `appsettings*.json` and user secrets when run with
`dotnet run`.

| Variable | Required | What |
| --- | --- | --- |
| `Studio__PublicUrl` | yes | Studio's address as a browser sees it, origin only (`https://studio.example.org`). Plain `http` only for `localhost` or `127.0.0.1`. GitHub's callback is this plus `/auth/callback`. |
| `GitHub__ClientId` | yes | The OAuth App's client id. |
| `GitHub__ClientSecret` | yes | Its client secret. |
| `Upstreams__Store` | yes | Where store answers, from the backend. |
| `Upstreams__Frontend` | yes | Where the frontend's nginx answers, from the backend. |
| `Upstreams__Agent` | no | Where the Agent answers. Unset: `/agent/*` is 404. |
| `Upstreams__Scans` | no | Where the map scans' tiles and their `index.json` answer. Unset: `/scans/*` is 404 and Studio offers no scan. |
| `DataProtection__Path` | yes | The key ring's folder (above). |
| `GitHub__RevokeTimeoutSeconds` | no | How long Sign out waits for GitHub to revoke. Default 3. |

The backend does not start while one is missing or malformed, and names every one.

## A GitHub OAuth App

One per place Studio runs (this machine, each cluster), owned by the `line-age`
organisation so the organisation's app restrictions never block it: Organisation
settings, Developer settings, OAuth Apps, New OAuth App.

- Homepage URL: `Studio__PublicUrl`.
- Authorization callback URL: `Studio__PublicUrl` plus `/auth/callback`. On this machine,
  `http://localhost:47191/auth/callback`.
- Copy the client id; generate a client secret and copy it at once.

The backend asks for the `read:org` scope: store needs it to see team membership.

## Run it on this machine

In Docker, with the frontend's image beside it:

```sh
cp backend/.env.example backend/.env.local     # the client id and secret
docker compose -f compose.backend.yaml --env-file frontend/.env.local up --build
```

Then <http://localhost:47191>. Or with `dotnet run`, in front of `pnpm dev`:

```sh
cd backend
dotnet user-secrets set GitHub:ClientId <id> --project Studio.Api
dotnet user-secrets set GitHub:ClientSecret <secret> --project Studio.Api
dotnet run --project Studio.Api
```

`appsettings.Development.json` points it at store on 47110, the Agent on 47190 and the
frontend's dev server on 5173; it sets no address for the map scans. Store must run with
`LINEAGE_GITHUB_TEAMS` naming the teams that may sign in.

## Develop

```sh
cd backend
dotnet build Studio.slnx
dotnet test
dotnet format --verify-no-changes
```

The tests run the backend on Kestrel against stand-ins for GitHub, store, the Agent, the
map scans and the frontend, and drive it as a browser does.
