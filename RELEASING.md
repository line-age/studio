# Releases and versions

Studio has one version for all of it: the frontend, the backend and the Agent are built from
one commit and deployed together. The git tag (`v0.2.0`) is the version. The `version` fields
in `frontend/package.json` and `agent/pyproject.toml` are not used and are not kept in step.
The first release is `0.1.0`.

## Which number

[Semantic Versioning](https://semver.org), seen from whoever runs Studio. A breaking change
is one they must act on: a setting renamed or newly required, a newer
[store](https://github.com/line-age/store) needed, saved chats that no longer open.

| Change since the last release | Before 1.0       | From 1.0         |
| ----------------------------- | ---------------- | ---------------- |
| Breaking                      | `0.2.3` → `0.3.0` | `1.2.3` → `2.0.0` |
| Something new                 | `0.2.3` → `0.3.0` | `1.2.3` → `1.3.0` |
| Fixes only                    | `0.2.3` → `0.2.4` | `1.2.3` → `1.2.4` |

## Making a release

1. Wait until `frontend`, `backend` and `agent` are green for the newest commit on `main`, and
   the `deploy-tag` run after the last of them.
2. On GitHub: Actions, `release`, Run workflow, on `main` (from any other
   branch the run is skipped). Or:

   ```sh
   gh workflow run release.yml -f version=0.2.0 -f highlights="What matters, in a few sentences."
   ```

   Say in the highlights what is breaking and what to do about it.

The workflow checks the number and that every part is green, adds the version tag to the images
already built for that commit, then publishes the git tag and the
[release](https://github.com/line-age/studio/releases) with its notes.

If it stops halfway, open that run and choose Re-run failed jobs, so it uses the same commit.
Starting a new run would take a newer one. If the re-run cannot finish, which happens when a
workflow file has changed on `main` since, start a new run with the next version.

Do not use "Create a new release" on GitHub: it makes a tag with no images behind it. A
published version is never moved or reused; a mistake is fixed by the next release. Releases come
only from the newest `main`, so older versions get no patches.

The notes list the merged pull requests by title. The label `enhancement` puts one under New
and `bug` under Fixed; without either it is under Other changes.

## Image tags

| Tag               | What it is                                              | Moves |
| ----------------- | ------------------------------------------------------- | ----- |
| `0.2.0`           | A release. Use the same one for all three images        | No    |
| `0.2`             | The newest patch of 0.2                                 | Yes   |
| `latest`          | The newest release                                      | Yes   |
| `deploy-<commit>` | A commit on `main` whose three images all exist         | No    |
| `sha-<commit>`    | One image of a commit; the other two may be missing     | Only if its build is re-run |
| `main`            | The newest build of `main`                              | Yes   |
