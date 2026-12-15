FROM docker.io/library/node:26.13.0-alpine3.24 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY . .
RUN npm run build

FROM docker.io/library/golang:1.27.3-alpine3.24 AS imgproxy
WORKDIR /src
COPY imgproxy/go.mod imgproxy/main.go ./
RUN CGO_ENABLED=0 go build -trimpath -ldflags='-s -w' -o /imgproxy .

FROM docker.io/library/caddy:2.11.7-alpine
LABEL org.opencontainers.image.source="https://github.com/gabors0/searxng-frontend" \
      org.opencontainers.image.description="A clean single-page search frontend for SearXNG with optional AI summaries" \
      org.opencontainers.image.licenses="AGPL-3.0-or-later"
# Strip file capabilities from /usr/bin/caddy so non-root containers with --cap-drop ALL can exec it on PORT=8080.
# Root containers with cap_add: [NET_BIND_SERVICE] can still bind port 80 without file capabilities.
RUN cp /usr/bin/caddy /tmp/caddy && mv /tmp/caddy /usr/bin/caddy && chmod 0755 /usr/bin/caddy
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
COPY --from=imgproxy /imgproxy /usr/local/bin/imgproxy
# Run through sh, because a POSIX ACL on the build context file overrides COPY --chmod and removes the exec bit.
COPY imgproxy/start.sh /usr/local/bin/start.sh
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -q --spider "http://127.0.0.1:${PORT:-80}/healthz" || exit 1
CMD ["/bin/sh", "/usr/local/bin/start.sh"]
