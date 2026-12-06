ARG NODE_DIGEST=sha256:e3099fbcc726405fd7fcbfe6035f2c12b432dcb92e738bc89e9519fa8845244a
FROM docker.io/library/node:26-bookworm@${NODE_DIGEST}

ARG NODE_DIGEST
ARG PLAYWRIGHT_VERSION=1.62.1
ARG PLAYWRIGHT_BROWSER=chromium-headless-shell
ENV COREPACK_HOME=/opt/corepack \
    COREPACK_DEFAULT_TO_LATEST=0 \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright

RUN set -eux; \
    export DEBIAN_FRONTEND=noninteractive; \
    apt-get update; \
    apt-get install -y --no-install-recommends nginx-light caddy; \
    npm install --global --no-audit --no-fund corepack@0.37.0 "playwright@${PLAYWRIGHT_VERSION}"; \
    corepack enable pnpm; \
    corepack install --global pnpm@12.6.0; \
    test "$(pnpm --version)" = 12.6.0; \
    playwright install --with-deps --only-shell chromium; \
    test "$(node -p "require('/usr/local/lib/node_modules/playwright/node_modules/playwright-core/package.json').version")" = "$PLAYWRIGHT_VERSION"; \
    test -n "$(find "$PLAYWRIGHT_BROWSERS_PATH" -maxdepth 1 -type d -name 'chromium_headless_shell-[0-9]*' -print -quit)"; \
    test -z "$(find "$PLAYWRIGHT_BROWSERS_PATH" -maxdepth 1 -type d -name 'chromium-[0-9]*' -print -quit)"; \
    test -z "$(find "$PLAYWRIGHT_BROWSERS_PATH" -iname '*widevine*' -print -quit)"; \
    install -d /usr/local/share/ci-browser; \
    printf '%s\n' "$PLAYWRIGHT_VERSION" > /usr/local/share/ci-browser/playwright-version; \
    printf '%s\n' "$PLAYWRIGHT_BROWSER" > /usr/local/share/ci-browser/playwright-browser; \
    chmod -R a+rX "$COREPACK_HOME" "$PLAYWRIGHT_BROWSERS_PATH" /usr/local/share/ci-browser; \
    npm cache clean --force; \
    rm -rf /var/lib/apt/lists/*

# Corepack owns pnpm version selection. Do not let pnpm re-resolve the pinned
# tool via the registry on project startup; project dependency installs stay online.
ENV COREPACK_ENABLE_NETWORK=0 \
    pnpm_config_pm_on_fail=ignore
LABEL org.opencontainers.image.title="ci-browser" \
      org.opencontainers.image.source="https://github.com/butshouldwe/ci-images" \
      org.opencontainers.image.base.name="docker.io/library/node:26-bookworm" \
      org.opencontainers.image.base.digest="${NODE_DIGEST}" \
      io.github.butshouldwe.playwright.version="${PLAYWRIGHT_VERSION}" \
      io.github.butshouldwe.playwright.browser="${PLAYWRIGHT_BROWSER}"
COPY --chmod=0755 scripts/check-playwright scripts/resolve-playwright-version /usr/local/bin/
