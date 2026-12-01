# Frostride: one container serving the API and all four apps.
#   docker build -t frostride --build-arg VITE_CONTACT_EMAIL=hello@example.com .
#   docker run -p 127.0.0.1:8787:8787 -v frostride-data:/data --env-file .env frostride
# Publish on 127.0.0.1 only and put HTTPS (Caddy) in front; never expose 8787 to the internet.

FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages ./packages
COPY apps ./apps
COPY scripts ./scripts
COPY vite.shared.js ./
RUN npm ci --no-audit --no-fund
ARG VITE_TILE_URL
ARG VITE_TILE_ATTRIBUTION
ARG VITE_CONTACT_EMAIL
ARG VITE_CONTACT_PHONE
ARG VITE_COMPANY_NAME
ARG VITE_COMPANY_ADDRESS
ARG VITE_COMPANY_REGISTRATION
ARG VITE_ANDROID_SHIPPER_URL
ARG VITE_ANDROID_DRIVER_URL
ARG VITE_SITE_URL
RUN npm run build

FROM node:24-slim
ENV NODE_ENV=production \
    DATA_DIR=/data \
    PORT=8787 \
    HOST=0.0.0.0 \
    SERVE_STATIC=on
WORKDIR /app
COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/packages/data ./packages/data
COPY --from=build /app/apps/server ./apps/server
COPY --from=build /app/apps/shipper/dist ./apps/shipper/dist
COPY --from=build /app/apps/driver/dist ./apps/driver/dist
COPY --from=build /app/apps/admin/dist ./apps/admin/dist
COPY --from=build /app/apps/site/dist ./apps/site/dist
# The server has no third-party runtime dependencies; link the shared package only.
RUN mkdir -p node_modules/@frostride && ln -s ../../packages/data node_modules/@frostride/data \
 && mkdir -p /data && chown -R node:node /data
USER node
VOLUME ["/data"]
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:8787/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "--disable-warning=ExperimentalWarning", "apps/server/src/main.js"]
