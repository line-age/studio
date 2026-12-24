# AGENTS.md: signing in and the account menu

`frontend/AGENTS.md` holds the rules for the whole app; this file adds the rules for this part.
The account menu's code is in `src/screens/studio/account/`.

- Sign-in (`src/screens/sign-in/`, Figma section 19, `425:15687`). `src/data/session.ts`
  says who is using Studio (`loadSession`: the sample, Local developer, signed in, signed
  out, in no team) and is the one place a sign-in ending is heard: every request
  to `/store` goes (and the Agent's client) through `studioFetch`, which sends
  `X-Studio: 1` and, on a 401 or a read refused with 403 (out of the team) while signed in,
  raises "Sign in again" over the screen; a 403 on a write stays that write's error. It is kept in
  `session.ts`, so one that comes back before anything listens is not lost (`SignInAgain`, `425:15755`), the view kept in the URL. `SessionGate`
  shows the sign-in page in place of Studio until there is a session; nothing of store's
  shows before. The page is one card in the middle of a picture of Studio's basemap (`sign-in-backdrop.tsx`,
  `sign-in-map.tsx`, `assets/basemap-us.webp`): no map library and no map token load before sign-in. The
  picture covers the window, muted under a pale veil, and an invented network that grows by map edition is
  drawn over it (`growth.ts`, which also places a longitude and latitude on the picture), with two invented
  people's pointers. The gate sends a sign-in that did not end in a session back with
  `?sign_in=not_in_team&login=` or `?sign_in=failed`; `signInReturn` reads it once and the
  words leave the address. `SessionGate` hands the session down (`SessionContext`); the
  top bar's right end shows who it is (`screens/studio/account/`: `AccountMenu`, Figma `459:16690`; parts
  `AccountButton` and `PersonAvatar`): every menu holds "Lengths in" (Miles, Kilometres);
  signed in, the avatar and name open a menu with the
  GitHub login and Sign out (`signOut`: `POST /auth/logout`, then the same view loaded in
  place; if the gate does not answer, the person stays signed in and a toast says so);
  Local developer, a grey avatar and a menu that says there is no sign-in; on the
  sample, an invented person and the same.
