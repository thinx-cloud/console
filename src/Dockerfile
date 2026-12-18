# docker build -t thinx/console .

FROM thinxcloud/console-build-env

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
ARG GOOGLE_MAPS_APIKEY
ARG VERSION_CODE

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
ENV GOOGLE_MAPS_APIKEY=${GOOGLE_MAPS_APIKEY}
ENV VERSION_CODE=${VERSION_CODE}

ENV NGINX_HOST=${WEB_HOSTNAME}
ENV NGINX_PORT=80
ENV CACHEBUST=1

# Create app directory
WORKDIR /home/node/build

# Install app dependencies & source code
COPY package.json ./

COPY . .

RUN npm install . \
    && echo "$VERSION_CODE" > version_code \
    && cat version_code \
    && npm run test:csp \
    && npm run build \
    && npm run test:csp:built

RUN rm -rf .git

#
# Deployment Image
#

# needs to include gulp

FROM nginx:1.31.10-alpine
ARG WEB_HOSTNAME

RUN apk add procps

WORKDIR /usr/share/nginx/html
COPY --from=0 /home/node/build/html .

# The dark-delivery html-next symlink (08-02 Q2 shared-mount fix) was removed at Vue 2 retirement
# (08-04): the thx_console map seam is gone from all 4 lockstep confs, so `location /` points at
# the single /usr/share/nginx/html root and html-next is never referenced.

COPY default.conf /etc/nginx/conf.d/default.conf
RUN web_hostname="${WEB_HOSTNAME:-localhost}" \
    && sed -i "s|__WEB_HOSTNAME__|${web_hostname}|g" /etc/nginx/conf.d/default.conf

# The runtime image only serves static files: nothing here, in the entrypoint
# scripts or in the compose/swarm service definitions calls curl, and the
# builder stage is discarded. Dropping it also purges libcurl, c-ares, libidn2
# and libunistring -- nginx links against none of them -- which removes curl's
# TLS/DNS stack from the CVE surface of the shipped image. Busybox wget remains,
# so add a HEALTHCHECK with that if one is ever needed.
RUN apk del curl

# Expose port (HOST:CONTAINER; nginx, may be configured from outside with docker-compose)
EXPOSE 7440:80
