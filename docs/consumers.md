# Using CI images from a job

## Using ci-base

After publication, pin `ghcr.io/butshouldwe/ci-base@sha256:<published-digest>`.
Keep the previous digest for rollback. Do not pin the moving `trixie` tag.
For a private package, use the job credentials described below with read access
to `ci-base`.

Run the guard from your project directory after checkout. For example, with
`"packageManager": "pnpm@11.19.0"` in `package.json`:

```sh
check-ci-base 11.19.0 0.9.26 3.13.5
```

The arguments are your expected pnpm, uv and managed Python versions. For
`pnpm@12.6.0`, change the first argument to `12.6.0`. The guard checks the
actual tools without downloading them. If they differ, use a matching image
digest or rebuild. Install project dependencies as usual.

Use `uv venv --python 3.13.5 --managed-python` for the exact interpreter.
`python3` uses Debian's 3.13 release, which can differ at the patch level.
For trusted browser tests that accept Debian Chromium, use `/usr/bin/chromium`.
For Playwright's matching headless shell, use `ci-browser` instead.

## Using ci-browser

The GHCR package is `ghcr.io/butshouldwe/ci-browser`. Pin it
by digest, not by the convenience tag.

```yaml
container:
  image: ghcr.io/butshouldwe/ci-browser@sha256:<published-digest>
```

Public pulls need no credentials. For private pulls, `container.credentials` is per job in both Forgejo Actions (runner v13 and later
removed the runner-wide `DOCKER_USERNAME`/`DOCKER_PASSWORD` fallback) and GitHub
Actions. There is no runner-wide login to configure.

## Forgejo runner

Forgejo job containers pull with the credential in the job definition:

```yaml
jobs:
  gate:
    runs-on: docker
    container:
      image: ghcr.io/butshouldwe/ci-browser@sha256:<published-digest>
      credentials:
        username: ${{ secrets.CI_BROWSER_GHCR_USER }}
        password: ${{ secrets.CI_BROWSER_GHCR_TOKEN }}
```

- `CI_BROWSER_GHCR_TOKEN` is a read-only GitHub credential with package-read
  scope (`read:packages`); its account must be granted read on the package.
- `CI_BROWSER_GHCR_USER` is that account's login name. A token alone is not
  enough for the Docker auth exchange.
- Store both as Actions secrets (repository or organization), never in a
  workflow file. Rotating the token is a credential change: preview it first.

A job container is pulled before the first step, so a pull failure shows as a
job that never starts. Record cold and warm pull times once per runner; the
Forgejo runner's Docker 20.10 cannot pull zstd layers, which is why
`publish.yml` rejects anything but gzip layer media types.

## GitHub-hosted runners (including Blacksmith)

Use the job's own `GITHUB_TOKEN`; no stored secret:

```yaml
jobs:
  gate:
    runs-on: blacksmith-4vcpu-ubuntu-2404   # or ubuntu-24.04
    permissions:
      contents: read
      packages: read
    container:
      image: ghcr.io/butshouldwe/ci-browser@sha256:<published-digest>
      credentials:
        username: ${{ github.actor }}
        password: ${{ secrets.GITHUB_TOKEN }}
```

The token is scoped to the consuming repository, so that repository must be
granted read on the package: **org `butshouldwe` → Packages → `ci-browser` →
Package settings → Manage Actions access → Add repository → Read**. Do this for
every consuming repository. Without the grant the pull is denied even though the
token is valid.

Private pulls are not covered by host image caches on hosted runners. Expect a
registry pull on each job; measure it on the runner you use before promising a
setup budget.

## Version guard (required first step)

The image's Playwright revision must equal the one the project resolves. Run the
guard before the test step, and never run `playwright install` to paper over a
mismatch:

```yaml
    steps:
      - uses: actions/checkout@<pinned-sha>   # v6/v7, pinned
        with:
          persist-credentials: false
      - name: Check the image matches the lockfile
        run: |
          version=$(resolve-playwright-version pnpm-lock.yaml)
          check-playwright "$version"
```

`resolve-playwright-version` and `check-playwright` are both in the image.
`resolve-playwright-version` prints the single `playwright-core` version in a
frozen `pnpm-lock.yaml` and exits non-zero when there is none or more than one,
so a multi-version workspace fails closed instead of testing against a guess.
`check-playwright` compares that version to the image marker and prints the
rebuild/digest-move remedy on mismatch.

Both commands need no network and no Docker socket.

## What the image provides

- Node 26 (Debian Bookworm base, digest-pinned), Corepack 0.37.0 and pnpm 12.6.0
  cached for offline startup.
- Playwright 1.62.1's Chromium **headless shell** and OS dependencies under
  `/ms-playwright` (`PLAYWRIGHT_BROWSERS_PATH` is set). No full Chrome for
  Testing tree, no Widevine.
- `nginx-light` and `caddy` binaries for header and front-door harnesses.

Install project dependencies as usual; the image only removes the per-job
browser and OS-package installs.

## Project-specific test images

This repository owns only the shared base. A project that needs extra system
packages, a different browser channel or its own harness binaries should build
and publish a **companion image in the project's own repository**, pinned to
this base by digest:

```dockerfile
FROM ghcr.io/butshouldwe/ci-browser@sha256:<published-digest>
RUN apt-get update \
 && apt-get install -y --no-install-recommends <packages> \
 && rm -rf /var/lib/apt/lists/*
```

Rebuild the companion when the base digest moves, and keep the companion's
registry visibility and access grants under the project that owns it. Do not add
project-specific tooling here: every layer added to this base is paid for by
every consuming project and every pull.
