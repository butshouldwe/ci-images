FROM docker.io/library/node:26-trixie@sha256:92161bd46fb90ae229ff170d73c37f231bb152f52d2264b72b8ac5d00c760f21

LABEL org.opencontainers.image.title="ci-base" \
      org.opencontainers.image.source="https://github.com/butshouldwe/ci-images" \
      org.opencontainers.image.base.name="docker.io/library/node:26-trixie" \
      org.opencontainers.image.base.digest="sha256:92161bd46fb90ae229ff170d73c37f231bb152f52d2264b72b8ac5d00c760f21"

RUN set -eu; \
    apt-get update; \
    DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
        chromium git-lfs python3-venv; \
    apt-get clean; \
    rm -rf /var/lib/apt/lists/*

ENV COREPACK_HOME=/opt/corepack \
    COREPACK_DEFAULT_TO_LATEST=0 \
    UV_PYTHON_INSTALL_DIR=/opt/uv-python

RUN set -eu; \
    npm install --global --no-audit --no-fund corepack@0.37.0; \
    corepack enable pnpm; \
    corepack install --global pnpm@11.19.0; \
    test "$(pnpm --version)" = 11.19.0; \
    corepack install --global pnpm@12.6.0; \
    # First launch downloads pnpm 12's native executable into the cache.
    test "$(pnpm --version)" = 12.6.0; \
    chmod -R a+rX "$COREPACK_HOME"; \
    npm cache clean --force

# Check the upstream release archives before extracting either executable.
RUN set -eu; \
    tmp=$(mktemp -d); cd "$tmp"; \
    curl -fsSL --retry 3 -o uv.tar.gz https://github.com/astral-sh/uv/releases/download/0.9.26/uv-x86_64-unknown-linux-gnu.tar.gz; \
    curl -fsSL --retry 3 -o gitleaks.tar.gz https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_linux_x64.tar.gz; \
    echo '30ccbf0a66dc8727a02b0e245c583ee970bdafecf3a443c1686e1b30ec4939e8  uv.tar.gz' | sha256sum -c -; \
    echo '551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb  gitleaks.tar.gz' | sha256sum -c -; \
    tar -xzf uv.tar.gz --strip-components=1; \
    tar -xzf gitleaks.tar.gz gitleaks LICENSE; \
    install -m 0755 uv uvx gitleaks /usr/local/bin/; \
    install -Dm 0644 LICENSE /usr/local/share/doc/gitleaks/LICENSE; \
    curl -fsSL --retry 3 -O https://raw.githubusercontent.com/astral-sh/uv/0.9.26/LICENSE-MIT; \
    echo '860e3d7a86b84e6a7012c7a635fc64df475cebc6cce34dfeb73a5982ec58176c  LICENSE-MIT' | sha256sum -c -; \
    install -Dm 0644 LICENSE-MIT /usr/local/share/doc/uv/LICENSE-MIT; \
    cd /; rm -rf "$tmp"

RUN set -eu; \
    uv python install --no-cache --no-bin 3.13.5; \
    chmod -R a+rX "$UV_PYTHON_INSTALL_DIR"

# Corepack selects the cached version. Project dependency installs stay online.
ENV COREPACK_ENABLE_NETWORK=0 \
    pnpm_config_pm_on_fail=ignore
COPY --chmod=0755 check-ci-base /usr/local/bin/
