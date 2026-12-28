# AGENTS.md: the Studio backend

The front door of Lineage Studio. It signs a person in with GitHub, keeps the session in
a cookie the page cannot read, and passes Studio's requests on: `/store/*` to store with
the person's GitHub token, a person's own chats to the Agent and `/scans/*` to the map
scans' tiles with no token, every other path to the frontend's pages. It keeps the list of the chats in its own database. Store alone decides who may sign in. What the backend answers and why
is in [`README.md`](README.md); this file says how it is built and the rules for working
on it. It wins over any file above it for anything inside `backend/`.

## Rules

- **This repo is public.** Tests, fixtures and examples hold invented data only. Never a
  real person, GitHub login, team, token, host or cluster name.
- **No code comments.** Names and small methods say what code does. An escape hatch (a
  `#pragma warning disable`, a `[SuppressMessage]`) keeps its reason on the line.
- **No em-dashes or en-dashes** as separators, in code, docs or messages.

## The solution

- .NET 11. The solution `Studio.slnx` holds `Studio.Api` and `Studio.Tests`. Shared build
  settings are in `Directory.Build.props`; the SDK is pinned in `global.json`.
- Build from this folder: `dotnet build Studio.slnx`. Test: `dotnet test`.
- Format with `dotnet format` after writing code; CI runs `dotnet format --verify-no-changes`.
  Keep the code readable for a person first: short methods, plain names, no clever
  one-liners.
- Nullable warnings are errors, and so is a `switch` that misses a case (CS8509). A parameter of type `string` is never null: do not check
  it. Check for null only where the type says it may be (`string?`). The same goes for
  every type.
- What Studio knows about the network lives in store. Studio's own database holds the
  list of Agent chats and nothing else. Do not add Identity, or another kind of data, without the
  owner asking.

## Startup

`Program.cs` reads as a list of steps, each one an extension method in `Extensions/`:
`RegisterConfigs()`, `RegisterAuth()`, `RegisterAppServices()`, `RegisterProxy()`,
`RegisterDatabase()`, then `ValidateSettings()`, `PrepareDatabase()`, the middleware, `MapControllers()` and `MapStudioProxy()`. A new concern gets its own `Register...` method, not
lines in `Program.cs`.

## Controllers

- Prefer controllers over minimal API endpoints.
- Return concrete `Microsoft.AspNetCore.Http.HttpResults` types, or `Results<T1, T2>` when
  there are several outcomes, built with `TypedResults`. Never declare `IResult`,
  `IActionResult` or `ActionResult` on a new action.
- Never put static helper functions inside a controller. Mapping, validation and anything
  that decides something go in a service, registered in `RegisterAppServices()` and
  injected into the action with `[FromServices]`.
- The current person: inject `[FromServices] AuthenticatedUser`. Never read claims inside a
  controller.

## Signing in and authorization

- GitHub sign-in is the `AspNet.Security.OAuth.GitHub` provider with PKCE, the
  `read:org` scope and the callback `/auth/callback`; the session is ASP.NET Core cookie
  authentication. Do not hand-write the OAuth flow or the cookie's encryption.
- Store is asked who the person is once, at sign-in (the provider's `OnCreatingTicket`):
  `GET /me` with the new token. 200 with a person makes the session; 403 sends the person
  back with `?sign_in=not_in_team`; anything else with `?sign_in=failed`.
- Trust the validated cookie's claims for the current person and for authorization. Never
  ask store or GitHub again per request, in middleware or in a periodic cookie check. A
  session lasts seven days from sign-in and is never extended; a person removed from a
  team loses access at the next sign-in (store's own five-minute cache aside, see
  `README.md`).
- Everything requires the default policy, a signed-in person, set once on
  `MapControllers().RequireAuthorization()` and on the `/store`, `/agent` and `/scans` proxy routes.
  Only the sign-in actions and `/healthz` are `[AllowAnonymous]`, and the pages route,
  because the sign-in page itself must load. Do not add role, admin or UI-specific
  authorization attributes: store decides what a person may do.
- A request that changes something (anything but GET and HEAD) to `/store`, `/agent`,
  `/chats` or `/auth/logout` needs `X-Studio: 1` and Studio's own `Origin`, or it is refused with 403.
- The person's token never leaves the backend except as store's `Authorization` header,
  and never reaches a log.

## The chats' database

- PostgreSQL through EF Core, in `Chats/Data`: one class per table, described in `ChatsDb`.
  Names are snake_case and tables plural (`users`: `user` is reserved in PostgreSQL). A rule the data must keep is a constraint, not only a check in code.
- Change a class, then `dotnet ef migrations add <Name> -o Chats/Data/Migrations` (the name says what it does: `CreateUsersAndChats`) in
  `Studio.Api`. The backend applies migrations as it starts; EF's lock lets one copy do it.
- It holds whose a chat is, its title and its times. What was said is in the Agent's thread
  that `thread_id` names: never copy messages, answers or whether a chat is working into a table.
  Ask the Agent.
- A chat is marked as asked before its question is sent, and unmarked if the Agent did not
  take it.
- Every read of a chat goes through its owner. Someone else's chat answers 404, the same
  as one that does not exist.
- Deleting holds the chat's row (`for update`) while its thread goes. A question that was
  being sent meanwhile finds the row gone and deletes the thread again.

## Configuration

- Each settings class implements `IOptionsConfig` (a `static abstract string Section`) with
  data annotations (`[Required]`, `[Url]`, ...), and is registered in `RegisterConfigs()`
  with `AddConfig<T>()`. A rule across fields goes in `IValidatableObject.Validate`.
  Values worked out from a setting are methods, not properties: the validator reads every
  property.
- Settings are validated when the backend starts, in every environment
  (`ValidateSettings()`, before anything reads them): it refuses to start with one missing
  or malformed and names every one.
- Local secrets (the OAuth App's client secret) go in .NET user secrets, never in
  `appsettings*.json`. In a container every setting comes from the environment
  (`GitHub__ClientSecret`).
- The cookie keys (Data Protection) are kept in the folder `DataProtection:Path` names,
  shared by every copy of the backend; on a cluster, a mounted secret.

## Services and HTTP clients

- Call other services with typed clients: `AddHttpClient<TClient>()`, with `HttpClient`
  injected into the client class (`StoreClient`, `GitHubClient`). No named clients with a
  raw string.
- The proxy is YARP. Its routes and the token transform are set in `RegisterProxy()`; do
  not write a proxy by hand.
- Expected failures (store says no, GitHub did not answer, a value is invalid) are
  returned, not thrown: `Result<T, E>` from `Common/Result.cs`, with `Result.Ok(...)` and
  `Result.Err(...)`, read with `Match` or `Switch`. A typed client turns the
  `HttpRequestException` it catches into an `Err`. Throw only for what should never happen.
- The proxy forwards the path exactly as the browser sent it (an encoded `%2F` stays
  encoded); YARP's own prefix removal is only the fallback. So for `/agent` the raw path is
  what `ThreadOwnerCheck` reads: a short list of exact paths passes, the rest is 404. A path
  that is not on the list is added there with a test, never by loosening the pattern.
- Validate numbers and strings in request contracts with data annotations (`[Range]`,
  `[StringLength]`), not with guards such as `ArgumentOutOfRangeException.ThrowIfNegativeOrZero`
  in helpers or constructors.
- Time comes from an injected `TimeProvider`, so tests can move it.

## Tests

- TUnit, with Bogus for invented values and `FakeTimeProvider` for time.
- Through the real entry points: the app on Kestrel (`WebApplicationFactory` with
  `UseKestrel`, see `Harness/StudioHost.cs`) against stand-ins for GitHub, store, the Agent,
  the map scans and the frontend, each a small web app on a free port (`Harness/`), driven as a browser
  would: a cookie jar, redirects followed by hand (`Harness/Browser.cs`). Each test starts
  its own world; tests run in parallel. A service with logic no endpoint reaches gets its
  own tests through scoped DI.
- The database in tests is a real PostgreSQL in a container (Testcontainers), so Docker must
  run. Each test gets a database of its own.
- One behaviour per test, named as a sentence about what the backend does.
- Every rule above about tokens, cookies, `next`, the from-Studio check and what is passed
  on has a test, and the test fails when the rule is removed. Prove it when adding one:
  break the rule, watch the test fail, put it back.
- Report line and branch coverage of the changed files in a pull request
  (`dotnet test --coverage --coverage-output-format cobertura`).
