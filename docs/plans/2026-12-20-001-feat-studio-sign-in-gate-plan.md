---
title: "Studio: sign in with GitHub through the backend, local and on Kubernetes"
type: feat
status: active
date: 2026-12-20
origin: workspace docs/brainstorms/2026-12-20-studio-github-sign-in-gate-requirements.md (local)
---

# Plan: the backend, Studio's GitHub sign-in

2026-12-20. Not reviewed. Rewritten the same day for .NET (below, "Changed while building"). Measured on `studio` `origin/main` at `6dd5d6f`, `store` `origin/main`,
`deploy` `main`, georef branch `feat/image-service` at `a70a91e`.

Requirements R1 to R17 are the origin's (see origin). This plan cites them; it does not
restate them.

## Goal

- Build the gate studio#10 named and left out, as `studio/backend/`: GitHub sign-in, the person's token kept
  sealed in a cookie, `/store` and `/agent` passed on with it.
- Run it locally against real GitHub, beside the everyday "Local developer" mode.
- Make Studio deployable on a Kubernetes cluster from published images and a generic chart.

## What exists (measured)

- **Studio's half is built** (studio#10, merged). Contract the gate must keep:
  `frontend/src/data/session.ts` (`/auth/me`, `/auth/login?next=&account=choose`,
  `?sign_in=not_in_team&login=`, `?sign_in=failed`, `POST /auth/logout` with `X-Studio: 1`),
  `screens/sign-in/session-gate.tsx`. `studioFetch` sends `X-Studio: 1` on every request.
- **Frontend image** (`frontend/Dockerfile`): settings baked at build (`VITE_MAPBOX_TOKEN`,
  `VITE_DATA_SOURCE`, `VITE_STORE_NETWORK`, `VITE_FIXTURE_URL`, `VITE_AUTH`). Non-local image
  serves files only (`nginx.conf.template`), leaving `/store` and `/agent` to the gate. Reads
  of `import.meta.env`: 6, in `data/load-network.ts` (4), `data/session.ts` (1),
  `screens/studio/map/map-code.ts` (1).
- **No image is published.** `frontend.yml` and `agent.yml` build only. Store publishes to
  `ghcr.io/line-age/*` (amd64, arm64) from `main`: the pattern to copy.
- **Vite** already proxies `/auth`, `/store`, `/agent` to `GATE_URL` when set
  (`frontend/vite.config.ts:20`).
- **Local stack** (`tools/gas-stack.sh`, workspace): store always on the fake GitHub
  (`dev/fake-github/store.override.yaml`, team `local/dev`); the Agent reads store with the
  fixed token `local-dev`; Studio on 8080.
- **Store** (`src/lineage_store/auth.py`): a non-`lgt_` bearer is a GitHub token; store calls
  `GET /user`, then `GET /orgs/{org}/teams/{slug}/memberships/{login}` per team in
  `LINEAGE_GITHUB_TEAMS`, 403 if none active. Caches the verdict per token for
  `LINEAGE_AUTH_CACHE_SECONDS` (default 300). `GET /me` returns `agent_id`, `kind`, `name`,
  `may_assert_for_others`; no GitHub login.
- **georef** (`internal/auth/github.go`, unmerged): OAuth web flow, `state` in a signed cookie,
  `next` guard (`/` but not `//`), 7-day cookie, team check via `/user/teams`. Token thrown
  away; cookie signed, not encrypted.
- **deploy**: one chart, `store`; values carry `existingSecret`, `github.teams`; CI lints and
  installs in kind from published images. Lead is the Infrastructure project's.
- **Ports** (`controlplane/ports.md`): studio block 47190; 47190 is the Agent.

## External facts (checked 2026-12-20, docs.github.com, nuget.org, learn.microsoft.com)

- `prompt=select_account` forces GitHub's account picker for OAuth Apps (since 2024-06).
- Cancel returns `error=access_denied` with `state`; rarely seen (people close the tab).
  Other callback errors: `redirect_uri_mismatch`, `application_suspended`.
- PKCE (`S256`) supported for OAuth Apps since 2025-07, recommended for every client.
- `DELETE /applications/{client_id}/token`, Basic auth (client id, secret), body
  `{"access_token"}`, 204 or 422. Revokes that token only; that the authorization survives
  (next sign-in one click) is implied, not documented: test it.
- `read:org` is needed for store's membership call. An org-owned app is not blocked by the
  org's OAuth app restrictions.
- `gho_` tokens do not expire by default. 40 chars today; GitHub says budget 255.
- .NET 11 (2026-11-10, STS, supported to 2028-11-14, the same day as .NET 10 LTS).
  `AspNet.Security.OAuth.GitHub` 11.0.1 (aspnet-contrib), `Yarp.ReverseProxy` 2.3.0, TUnit
  1.95. Runtime image `mcr.microsoft.com/dotnet/aspnet:11.0-resolute-chiseled` (non-root, no
  shell).

## Changed while building (2026-12-20)

- **.NET in place of Go** (the owner, 2026-12-20): the gate is `studio/backend/`, beside
  `frontend/` and `agent/`, in .NET 11, with a library for GitHub sign-in. A Go gate was
  built first (same behaviour, standard library only) and replaced before review; its
  tests were ported. Rules for the code: `backend/AGENTS.md`, from the owner's list.
- **The framework does the crypto and the flow.** KTD4 and KTD5 become ASP.NET Core cookie
  authentication (Data Protection) and the OAuth handler's own state and correlation
  cookie. The key is a key ring in a folder (`DataProtection__Path`), not one 32-byte key.
- **Store is asked in `OnTicketReceived`**, after the code exchange and before any session
  exists, so a refusal is a redirect, not an exception.
- **The proxy forwards the browser's raw path.** YARP re-encodes a `%2F` it gets decoded
  (`a%252Fb`); the backend sends the raw target, minus the prefix, as the Go gate did.
- **Tests run the backend on Kestrel** (`WebApplicationFactory.UseKestrel`): the in-memory
  server has no raw target, so it could not show the encoded path.
- **Settings are checked first** (`ValidateSettings()` right after `Build()`): Data
  Protection reads its folder before the framework's own start-up check would run.
- **No `dev/github/store.override.yaml`.** Store's own Compose file checks real GitHub
  whenever `LINEAGE_GITHUB_TEAMS` is set; the local mode starts store without the fake's
  override instead.
- **The client id is checked when the backend starts** (letters, digits, dot, dash,
  underscore): it goes into the revoke call's path.

## Key decisions

- **KTD1. A .NET 11 service, `studio/backend/`** (the owner, 2026-12-20; it replaced the
  first choice, Go in `studio/gate/`). GitHub sign-in with `AspNet.Security.OAuth.GitHub`,
  the session with cookie authentication, the proxy with YARP. Behaviour as georef's
  `github.go` (flow, `next` guard, cookie flags); no shared code: georef's is unmerged and
  another team's.
- **KTD2. The backend is the front door.** Every request reaches it; it answers `/auth/*`
  and `/healthz`, passes `/store/*`, `/agent/*`, and the rest to the frontend's nginx. One
  shape locally and on the cluster; the ingress has one backend; the Origin check has one
  origin. nginx is unchanged (it already serves files only).
- **KTD3. Store decides who gets in.** After the code exchange: GitHub `GET /user` (login,
  name), then store `GET /me` with the token. 200: session. 403: `not_in_team` with the
  login. Anything else: `failed`. No team list in the backend.
- **KTD4. Session = one cookie**, `studio_session`, ASP.NET Core cookie authentication with
  the token saved in it (`SaveTokens`), encrypted by Data Protection. 7 days from sign-in,
  never extended (`SlidingExpiration` off). The key ring lives in one folder shared by
  every copy; deleting it signs everyone out (see origin: Scope Boundaries).
- **KTD5. The sign-in's own state** is the OAuth handler's: `state` carries `next` and the
  PKCE verifier, protected; a correlation cookie (`studio_sign_in`, 10 minutes, SameSite
  Lax) ties the callback to the browser that started it.
- **KTD6. Cookie flags from the public address.** `Studio__PublicUrl` https: `Secure`. http is
  accepted only for `localhost` or `127.0.0.1`; anything else refuses to start. No
  "insecure cookies" switch.
- **KTD7. Sign out revokes** with `DELETE /applications/{id}/token`, 3 s timeout, best
  effort. Store's 300 s cache means a copied cookie can still read store for up to five
  minutes after: said in the docs, not hidden.
- **KTD8. Outbound headers are the backend's.** To store: `Authorization: Bearer <token>` set,
  inbound `Authorization` and `Cookie` dropped. To the Agent and nginx: both dropped, nothing
  added (R9).
- **KTD9. Frontend settings at start, not build** (the owner, 2026-12-20: runtime config from
  the chart). nginx writes `/config.json` from env when the container starts; the app reads
  it once before rendering. Build-time `VITE_*` stays as the fallback for `pnpm dev` and the
  local image. `VITE_AUTH` stays build-time: only the local image has it.
- **KTD10. Three images published from studio `main`**: `studio-frontend`, `studio-backend`,
  `studio-agent`, as store publishes (public, amd64 and arm64).
- **KTD11. Local real sign-in is a mode of `gas-stack.sh`** (`backend`), never the default.
  Store restarts with real GitHub and `LINEAGE_GITHUB_TEAMS` from the person's env; the
  Agent gets a minted pipeline read token (store on real GitHub refuses `local-dev`).
- **KTD12. Port 47191 for the backend**, next free in studio's block.

## Pull requests, in merge order

One per repo (AGENTS.md). Each names the others.

### PR 1. `studio`: the backend, runtime settings, published images

Worktree: `git worktree add -b feat/sign-in-gate ../studio-signin origin/main`.

**Commit 1. Backend (R1 to R13), .NET 11.**
- `backend/`: `Studio.slnx` with `Studio.Api` and `Studio.Tests`; `AGENTS.md` (the rules),
  `README.md`, `Directory.Build.props`, `global.json`.
- Settings (`Studio`, `GitHub`, `Upstreams`, `DataProtection` sections, `IOptionsConfig`,
  `AddConfig<T>()`), each missing or malformed one named and the start refused (R13).
- Sign in (`AuthController.Login`, the GitHub provider with PKCE, `read:org`,
  `prompt=select_account` on `account=choose`), store's verdict in `SignInEvents`, the
  session cookie (KTD4 to KTD6), `/auth/me`, Sign out with revoke (KTD7, R7).
- The front door (KTD2, KTD8): YARP routes for `/store`, `/agent` and the pages, the
  from-Studio check (R11), a named 502, request logs with the login and never the query
  or the token (R12).
- Tests on Kestrel against stand-ins for GitHub, store, the Agent and the frontend: every
  callback outcome, the `next` cases, cookie flags, the seven days, revoke (refused, down,
  slow), headers passed on and dropped, the encoded path, the stream, the 502, the
  settings. Each security rule's test fails when the rule is removed (planted, then put
  back).

**Commit 2. Backend: image and CI.**
- `backend/Dockerfile` (SDK 11 build, chiseled runtime, non-root, `/keys` owned by the app).
- `.github/workflows/backend.yml`: `dotnet format --verify-no-changes`, build with warnings
  as errors, `dotnet test` with coverage, image build; push to ghcr from `main`.

**Commit 3. Test: freeze how Studio reads its settings.** No application code.

**Commit 4. Refactor: the frontend reads its settings in one place.**
- New `frontend/src/data/settings.ts`; the 6 `import.meta.env` reads go through it. No
  behaviour change; the frozen tests are not edited.

**Commit 5. Frontend: settings at start (KTD9).**
- nginx template writes `/config.json` from `STUDIO_MAPBOX_TOKEN` and
  `STUDIO_STORE_NETWORK` (envsubst at container start); `main.tsx` waits for it before
  render. The data source stays build-time: the published image always reads store.
  A missing or empty value falls back to build-time values.

**Commit 6. CI: publish the frontend and Agent images (KTD10).**
- `frontend.yml`, `agent.yml`: on `main`, push to `ghcr.io/line-age/studio-*`, amd64 and
  arm64, as store's `ci.yml`. Pull requests build only. The published frontend image is
  built in store mode with no `VITE_AUTH` and no Mapbox token.

**Commit 7. Local: Studio behind the backend (R14).**
- `compose.backend.yaml`: generic frontend image plus the backend on host port 47191
  (`127.0.0.1` only), env from `backend/.env.local` (ignored), the key ring in a volume.
- Docs: root `README.md` (three ways to run), `frontend/README.md` (settings at start).

**Verify.** `agent/scripts/check`; `pnpm check` in the Playwright image; `dotnet test` and
`dotnet format --verify-no-changes` in `backend/`. By hand on the local stack with a real
OAuth app: sign in, `account=choose`, Cancel, not in a team (a second account), Sign out,
copied cookie after five minutes, backend restart keeps the session, cross-site POST
refused. Coverage of the changed files in Testing (lines and branches, both sides).

### PR 2. `deploy`: the `studio` chart (R16)

Depends on PR 1's published images.

- `charts/studio/`: Deployments and Services for the backend, frontend, Agent (`agent.enabled`,
  default true, the owner 2026-12-20; the README says that anyone signed in can then
  start paid cite searches); one Ingress to the backend. Probes: backend `/healthz`, nginx `/`, Agent `/ok`.
- Values: `publicUrl`, `github.clientId`, `existingSecret` (client secret), a volume for
  the key ring shared by the backend's replicas,
  `store.url`, `mapbox.token`, `network`; `agent.existingSecret` (model key, store read
  token, cite token). Generic defaults only (L-0006, L-0009).
- The Agent Service is ClusterIP and reached only through the backend (R9); an optional
  NetworkPolicy allows only the backend in.
- README: the chart, the OAuth app per environment (owned by the `line-age` org, `read:org`, callback
  `<publicUrl>/auth/callback`), and store's `github.teams` must hold the same teams.
- CI: lint, render, kind install with the backend pointed at a stand-in store; backend
  healthy.

### PR 3. `controlplane`: the backend's place

- `ports.md`: 47191, Studio's backend (KTD12). `components.md` (studio): the backend in
  one line.
- `decisions.md`: L-0015, Studio sign-in through its backend; store decides teams; token in
  an encrypted cookie. Cites L-0012.

### Workspace (commit, no PR)

- `tools/gas-stack.sh backend`: store restarted without the fake GitHub, with
  `LINEAGE_GITHUB_TEAMS` set, a
  pipeline read token minted for the Agent, `compose.backend.yaml` up, Studio at
  `http://localhost:47191`. `down` and the other modes put store back on the fake GitHub.
- `SETUP.md` step 7, `AGENTS.md` (Studio item 13: the exchange is the backend's),
  `research/store-api.md` (people sign in through Studio's backend).
- `research/studio-sign-in.md`: Progress (R1 to R17, PRs) and Change log, updated after each
  PR.

## Test scenarios across the parts

1. Member signs in from a deep view (`/?net=...&s=...`): lands there, avatar shows, store
   created their person on first sign-in.
2. Non-member: "not in a team" with their login; no request to `/store` succeeds.
3. Member removed from the team mid-session: within store's cache, a read gets 403; Studio
   shows "Sign in again".
4. Sign out, then replay the copied cookie: store refuses it once its cache (300 s) lapses.
5. Backend restarted (or two replicas sharing the key ring): no one signed out.
6. Agent answer streams through the backend as before.

## Risks

- Revoke keeping the authorization is undocumented: if it does not, every sign-in after a
  Sign out shows GitHub's consent page. Checked by hand in PR 1; fallback: drop the cookie
  only, owner to decide.
- Store's cache: up to 300 s of access after Sign out or leaving a team. Chart could set
  `LINEAGE_AUTH_CACHE_SECONDS` lower at a GitHub-rate cost.
- A store 403 for a login registered as a pipeline reads as "not in a team". Rare; accepted.
- The backend fronts static files too: small extra hop. Accepted for one shape everywhere.
- `GATE_URL` with `pnpm dev` needs an OAuth app whose callback is Vite's origin; documented,
  not set up.

## Sources

- Origin: workspace `docs/brainstorms/2026-12-20-studio-github-sign-in-gate-requirements.md`
  (local). Carried: the gate as a service in studio (Go there; .NET 11 since, the owner);
  store decides; encrypted cookie, 7 days fixed; revoke on Sign out; Agent pass-through; two
  local modes; image plus chart.
- line-age/studio#10 (Studio's half and the gate's contract).
- georef `feat/image-service`: `internal/auth/github.go`, `docs/auth.md`.
- store `src/lineage_store/auth.py`, `config.py`.
- docs.github.com: authorizing OAuth apps; troubleshooting authorization errors; REST OAuth
  applications; REST team members; OAuth app access restrictions. aspnet-contrib
  `AspNet.Security.OAuth.GitHub` 11.0.1 source; learn.microsoft.com: YARP, cookie
  authentication, Data Protection key storage.

## Unresolved questions

1. Which GitHub team(s) admit people: locally, and on the cluster (`LINEAGE_GITHUB_TEAMS`)?
2. The OAuth Apps belong to the `line-age` GitHub org (the owner, 2026-12-20), one per
   environment (local, each cluster). Still open: which environments get one, and where
   their secrets live on the cluster.
3. `studio-agent` image public on ghcr like store's? (No secrets in it.)
4. Lower store's auth cache on the cluster for a quicker effect of Sign out and team removal?
5. If revoke turns out to drop the authorization: keep revoke (consent page each time) or
   drop the cookie only?
