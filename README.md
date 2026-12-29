# ci-images

Choose a Linux/amd64 image for your job. Both images cache tools, not project dependencies.

## ci-base

Use `ci-base` for Node 26 and Python jobs on Debian Trixie. Corepack selects pnpm 11.19.0 or 12.6.0 from your `packageManager` field without a download. The image includes uv 0.9.26, managed CPython 3.13.5, Debian Python 3.13 with venv, Git LFS, Gitleaks 8.30.1 and Debian Chromium. It does not include Playwright.

```sh
bash scripts/build-and-test-base ci-base:local
```

The smoke test runs offline as `node`. It exercises both pnpm pins, creates a virtual environment and checks the tools against a deliberate version mismatch. A separate filesystem check rejects Widevine files. See [Using ci-base](docs/consumers.md#using-ci-base) for the version check.

`ci-base.yml` verifies changes to the image and its scripts. Publishing requires `CI_BASE_PRIVATE_PUBLISH_APPROVED=true` and a manual run on `main` with `publish=true` and the full reviewed commit as `expected_sha`. Review browser redistribution terms and package visibility before approval. The workflow checks gzip layers and attests the digest. Debian package versions can change between builds.

## ci-browser

`ci-browser` is a Linux/amd64 job image for trusted browser tests. It includes Node 26 on Debian Bookworm, Corepack 0.37.0 with pnpm 12.6.0 cached for offline startup, Playwright 1.62.1's Chromium headless shell (`--only-shell`) and its system dependencies, nginx-light, and Caddy. No package install at job startup is needed for these tools; install your project's own dependencies as usual.

The image intentionally ships the headless shell only. It has no full Chrome for Testing tree and no Widevine module. Consumers that launch a headed browser or a named `chromium` channel need a different image.

### Build and verify locally

```sh
bash scripts/build-and-test ci-browser:local
```

The smoke test runs without external networking. It checks Node, offline pnpm as a non-root user both with and without a matching `packageManager` field, the image's Playwright version, browser and base-digest labels, the version marker file, and rejection of a deliberately mismatched Playwright version. Corepack selects the cached pnpm and will not download another version; pnpm does not repeat tool-version resolution. This does not disable project dependency downloads. The test also asserts that only the headless shell tree is present, launches it, and makes real loopback requests to nginx and Caddy. Use the image only for trusted tests, not for browsing untrusted websites.

### Use a published image

Check the package visibility before you configure access. Use the digest from a successful publish job, not its mutable convenience tag. The initial tag is `playwright-1.62.1`.

```yaml
container:
  image: ghcr.io/butshouldwe/ci-browser@sha256:<published-digest>
```

Private pulls need a job-level credential; there is no runner-wide login. See [Consumers](docs/consumers.md) for the GitHub-hosted and Forgejo snippets and the package access grants.

This repository owns only the shared base. A project that needs extra system packages, another browser channel or its own harness binaries publishes a companion image in its own repository `FROM` this digest; see [Consumers](docs/consumers.md#project-specific-test-images).

Immediately after checkout and before installing dependencies, run `check-playwright "$resolved_playwright_core_version"`. Supply the exact version selected by the job's importer/dependency chain in its frozen lockfile, not the `package.json` range or the first version found in a multi-importer lockfile. The guard reads the same version embedded in the image label; it needs no Docker socket. An unresolved or ambiguous version must fail in the consumer's resolver. On mismatch, move to a reviewed matching digest or rebuild from the version in the lockfile. Do not run `playwright install` in the job to hide a mismatch. Retain the earlier digest for rollback.

### Maintainers

Pull requests and build-input changes pushed to `main` run the read-only build and smoke test. Publishing is gated by the repository variable `CI_BROWSER_PRIVATE_PUBLISH_APPROVED` and a manual dispatch pinned to the reviewed `main` commit. The gate exists because publishing puts browser binaries into a registry: set it only for a decision that names the exact image contents and the package visibility. Once set, dispatch `publish.yml` with `publish=true` and `expected_sha` set to the full reviewed `main` commit. It smoke-tests the image it pushes, checks the served manifest's layer media types, and attests the pushed digest. For verification after publication:

```sh
gh attestation verify oci://ghcr.io/butshouldwe/ci-browser@sha256:<published-digest> --repo butshouldwe/ci-images
```

Update the default `PLAYWRIGHT_VERSION` in `Dockerfile` for a new browser build. The base image digest, JavaScript tool versions and pnpm version are pinned; Debian packages still follow Bookworm's repositories at build time. Rebuilds can therefore produce a different digest even for the same Playwright version. Playwright's headless-shell revision must match the consumer's `playwright-core`; `check-playwright` enforces it.

See [Contributing](CONTRIBUTING.md) and [Security](SECURITY.md). The [MIT license](LICENSE) applies to this repository's source, not the included third-party software. Retain the upstream license and notice files for every bundled component; Debian package notices are under `/usr/share/doc` and browser notices ship with the upstream artifacts.
