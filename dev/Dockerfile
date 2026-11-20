# This is a portable development environment image for building and testing the Console

# docker build -t thinxcloud/console-build-env .

FROM ubuntu:latest
USER root

# Install, build, protect (dependencies for Cypress, NodeJS/NPM and eslint)
# Node 24 LTS (off EOL Node 25). npm is pinned to 12.2.3 below: npm bundles undici
# as its registry client, and 12.2.3 bundles the patched undici 6.29.1 (fixes the
# 6.28.x advisories). Cypress needs only the libnotify runtime (libnotify4), not
# the -dev header chain.
RUN apt-get update \
    && apt-get install -y -qq curl gnupg2 python3 g++ build-essential libgtk-3-0 libgtk2.0-0 libgbm-dev libnotify4 libnss3 libxss1 libxtst6 xauth xvfb git procps \
    && mkdir -p /etc/apt/keyrings \
    && curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key | gpg --dearmor -o /etc/apt/keyrings/nodesource.gpg \
    && echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_24.x nodistro main" | tee /etc/apt/sources.list.d/nodesource.list \
    && apt-get update \
    && apt-get install -y -qq nodejs \
    && npm install -g npm@12.2.3 \
    && npm install -g node-gyp eslint \
    && apt-get clean