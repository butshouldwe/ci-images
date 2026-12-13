# Contributing

Open pull requests against `main` on GitHub. Run `bash scripts/build-and-test ci-browser:local` and report what ran, including platform and any failing checks. For dependency changes, name the source and version, and keep the matching and mismatching Playwright controls. The image ships the Chromium headless shell only; a change that adds the full Chromium tree or any Widevine file must be rejected, not reviewed as a size trade-off. Do not commit image archives, logs, credentials or local machine configuration.

## Tests

A change that adds behavior adds a test that fails without it, and the pull
request says how you saw it fail. Dependency updates keep the matching and
mismatching Playwright controls.

## AI-assisted contributions

AI-assisted contributions are welcome. Disclose the assistance in the pull
request template, and you own the change. There is no CLA and no DCO:
contributions are accepted under the MIT licence, inbound equal to outbound.
