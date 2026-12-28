# Releases and versions

Studio has one version for all of it: the frontend, the backend and the Agent are built from
one commit and deployed together. The git tag (`v0.2.0`) is the version. The `version` fields
in `frontend/package.json` and `agent/pyproject.toml` are not used and are not kept in step.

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

1. Wait until `main` is green, `deploy-tag` included.
2. On GitHub: Actions, `release`, Run workflow, on `main`. Or:

   ```sh
   gh workflow run release.yml -f version=0.2.0 -f highlights="What matters, in a few sentences."
   ```

   Say in the highlights what is breaking and what to do about it.

The workflow checks the number, names the images already built for that commit, then
publishes the tag and the [release](https://github.com/line-age/studio/releases) with its
notes. If it stops halfway, run it again with the same version.

Do not use "Create a new release" on GitHub: it makes a tag with no images behind it. A
published version is never moved or reused; a mistake is fixed by the next patch.

The notes list the merged pull requests by title. The label `enhancement` puts one under New
and `bug` under Fixed; without either it is under Other changes.

## Image tags

| Tag               | What it is                                              | Moves |
| ----------------- | ------------------------------------------------------- | ----- |
| `0.2.0`           | A release. Use the same one for all three images        | No    |
| `0.2`             | The newest patch of 0.2                                 | Yes   |
| `latest`          | The newest release                                      | Yes   |
| `deploy-<commit>` | A commit on `main` whose three images all exist         | No    |
| `sha-<commit>`    | One image of a commit; the other two may be missing     | No    |
| `main`            | The newest build of `main`                              | Yes   |
