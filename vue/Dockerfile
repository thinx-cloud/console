# docker build -t thinx/console .

# ---- shared contract: ARG/ENV names stay byte-identical across both builds ----
FROM thinxcloud/console-build-env:vue AS env

ARG COMPOSE_PROJECT_NAME
ARG LANDING_HOSTNAME
ARG WEB_HOSTNAME
ARG API_HOSTNAME
ARG API_BASEURL
ARG ENTERPRISE
ARG ENVIRONMENT
ARG GOOGLE_ANALYTICS_ID
ARG ROLLBAR_ACCESS_TOKEN
ARG CRISP_WEBSITE_ID

ARG VUE_APP_CRISP_WEBSITE_ID
ARG VUE_APP_API_HOSTNAME
ARG VUE_APP_ROLLBAR_ACCESS_TOKEN
ARG VUE_APP_LANDING_HOSTNAME
ARG VUE_APP_GOOGLE_ANALYTICS_ID
ARG VUE_APP_CONSOLE_HOSTNAME
ARG VUE_APP_BUILD_HASH

ENV COMPOSE_PROJECT_NAME=${COMPOSE_PROJECT_NAME}
ENV LANDING_HOSTNAME=${LANDING_HOSTNAME}
ENV WEB_HOSTNAME=${WEB_HOSTNAME}
ENV API_HOSTNAME=${API_HOSTNAME}
ENV API_BASEURL=${API_BASEURL}
ENV ENTERPRISE=${ENTERPRISE}
ENV ENVIRONMENT=${ENVIRONMENT}
ENV GOOGLE_ANALYTICS_ID=${GOOGLE_ANALYTICS_ID}
ENV ROLLBAR_ACCESS_TOKEN=${ROLLBAR_ACCESS_TOKEN}
ENV CRISP_WEBSITE_ID=${CRISP_WEBSITE_ID}

ENV VUE_APP_CRISP_WEBSITE_ID=${VUE_APP_CRISP_WEBSITE_ID}
ENV VUE_APP_API_HOSTNAME=${VUE_APP_API_HOSTNAME}
ENV VUE_APP_ROLLBAR_ACCESS_TOKEN=${VUE_APP_ROLLBAR_ACCESS_TOKEN}
ENV VUE_APP_LANDING_HOSTNAME=${VUE_APP_LANDING_HOSTNAME}
ENV VUE_APP_GOOGLE_ANALYTICS_ID=${GOOGLE_ANALYTICS_ID}
ENV VUE_APP_CONSOLE_HOSTNAME=${VUE_APP_CONSOLE_HOSTNAME}
ENV VUE_APP_BUILD_HASH=${VUE_APP_BUILD_HASH}

ENV NGINX_PORT=80
ENV CACHEBUST=1

# NODE_ENV stays development on purpose (yarn would drop devDependencies, incl. vite, under
# production): the Vue 3 build sets NODE_ENV=production on its own command line only.
ENV NODE_ENV=development

# ---- Vue 2 (frozen): today's build stage, unchanged except FROM and the moved NODE_OPTIONS ----
FROM env AS build-vue2
ENV NODE_OPTIONS=--openssl-legacy-provider

USER root

# Create app directory
WORKDIR /home/node/build

# Install app dependencies & source code
COPY package.json ./

COPY . .

ENV NVM_DIR=/root/.nvm
ENV NODE_VERSION="22.15"

RUN bash -c 'curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash && \
    echo $NVM_DIR && \
    source $NVM_DIR/nvm.sh && \
    nvm install $NODE_VERSION && \
    nvm use $NODE_VERSION && \
    nvm alias default $NODE_VERSION && \
    chmod +x /root/.nvm/nvm.sh && \
    nvm use 22 && \
    npm install -g npm yarn eslint node-gyp @vue/cli-service && \
    yarn install --frozen-lockfile && \
    yarn build && \
    yarn test:csp:dist'

# ---- Vue 3: base-image Node, no nvm, no legacy provider (engines guard in next/package.json) ----
FROM env AS build-vue3

USER root

WORKDIR /home/node/build-next/next
COPY next/package.json next/yarn.lock ./
RUN yarn install --frozen-lockfile --ignore-scripts

# default.conf after the install layer so a conf edit does not bust the dependency cache;
# test:contract reads ../default.conf, hence the build-next/{default.conf,next/} layout.
COPY default.conf /home/node/build-next/default.conf
COPY next/ ./
RUN NODE_ENV=production yarn build && yarn test:contract

#
# Deployment Image
#

# needs to include gulp
FROM nginx:1.31.10-alpine
ARG WEB_HOSTNAME
ENV NGINX_HOST=${WEB_HOSTNAME}

RUN apk add procps

WORKDIR /usr/share/nginx/html
COPY --from=build-vue2 /home/node/build/dist .
COPY --from=build-vue3 /home/node/build-next/next/dist /usr/share/nginx/html-next

COPY default.conf /etc/nginx/conf.d/default.conf
RUN nginx_host="${NGINX_HOST:-localhost}" \
    && sed -i "s|__NGINX_HOST__|${nginx_host}|g" /etc/nginx/conf.d/default.conf

# The runtime image only serves static files: nothing here, in the entrypoint
# scripts or in the swarm service definition calls curl, and the builder stage
# that does use it (nvm) is discarded. Dropping it also purges libcurl, c-ares,
# libidn2 and libunistring -- nginx links against none of them -- which removes
# curl's TLS/DNS stack from the CVE surface of the shipped image. Busybox wget
# remains, so add a HEALTHCHECK with that if one is ever needed.
RUN apk del curl

# Serve as the unprivileged `nginx` user (uid 101) instead of root. nginx keeps
# listening on 80 -- the port traefik targets in docker-swarm.yml -- through the
# NET_BIND_SERVICE file capability, which is in Docker's default capability set.
# The master no longer switches users, so the `user` directive goes; the pid file
# moves to /tmp and the proxy/temp cache dir is handed to nginx.
RUN apk add --no-cache --virtual .setcap libcap-setcap \
    && setcap cap_net_bind_service=+ep /usr/sbin/nginx \
    && apk del .setcap \
    && sed -i -e '/^user /d' -e 's|^pid .*|pid        /tmp/nginx.pid;|' /etc/nginx/nginx.conf \
    && chown -R nginx:nginx /var/cache/nginx

# Both dists present and the conf (placeholders substituted, user/pid edited) parses; as root, before USER nginx.
# `nginx -t` creates the pid file (root-owned) and the unprivileged master could not reopen it, so drop it.
RUN nginx -t && test -f /usr/share/nginx/html/index.html && test -f /usr/share/nginx/html-next/index.html \
    && rm -f /tmp/nginx.pid

USER nginx

# Expose port (HOST:CONTAINER; nginx, may be configured from outside with docker-compose)
EXPOSE 7440:80
