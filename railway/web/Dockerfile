# Railway target: full build of the Next.js standalone server in-image (the
# repo's apps/web/Dockerfile is runner-only and expects a host-built bundle).
#
# NEXT_PUBLIC_* values are baked with the well-known placeholders that
# apps/web/docker-entrypoint.sh rewrites at container start, so public URLs
# are settable as Railway runtime env vars (KORTIX_PUBLIC_*/NEXT_PUBLIC_*).
#
# Build from repo root: docker build -f railway/web/Dockerfile .
FROM node:22-slim AS build

WORKDIR /app

ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_OPTIONS="--max-old-space-size=6144"

# Well-known placeholders — see apps/web/docker-entrypoint.sh.
ENV NEXT_PUBLIC_SUPABASE_URL=https://placeholder.supabase.co
ENV NEXT_PUBLIC_SUPABASE_ANON_KEY=local-build-placeholder-anon-key
ENV NEXT_PUBLIC_BACKEND_URL=http://localhost:8008/v1
ENV NEXT_PUBLIC_APP_URL=http://localhost:3000
ENV NEXT_PUBLIC_BILLING_ENABLED=false

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY patches ./patches
COPY packages ./packages
COPY apps/web ./apps/web

RUN corepack enable pnpm && pnpm install --filter ./apps/web... --frozen-lockfile

WORKDIR /app/apps/web
RUN pnpm build

# Standalone output does not include public/ or .next/static — stage them in.
RUN mkdir -p .next/standalone/apps/web/public \
             .next/standalone/apps/web/.next/static && \
    cp -a public/. .next/standalone/apps/web/public/ && \
    cp -a .next/static/. .next/standalone/apps/web/.next/static/

# Verify the staged standalone output contains every required runtime asset.
RUN set -e; \
    test -s .next/standalone/apps/web/server.js; \
    test -d .next/standalone/apps/web/.next/static; \
    for asset in \
      public/react-xlsx/duke_sheets_wasm_bg.wasm \
      public/react-docx/docx_wasm_bg.wasm \
      public/pdfium/pdfium.wasm \
      public/maplibre/maplibre-gl-worker.mjs \
      public/maplibre/maplibre-gl-shared.mjs \
      public/emojibase/en/data.json \
      public/emojibase/en/messages.json \
      public/docs/index.html \
      public/docs/audit-actions/index.html \
      public/offline.html \
      public/sw.js \
    ; do \
      test -s ".next/standalone/apps/web/${asset}" || { \
        echo "Missing standalone asset: ${asset}" >&2; \
        exit 1; \
      }; \
    done


FROM node:22-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

COPY --chown=nextjs:nodejs --from=build /app/apps/web/.next/standalone ./
COPY apps/web/docker-entrypoint.sh /docker-entrypoint.sh
COPY apps/web/scripts/hydrate-environment-secret.mjs /hydrate-environment-secret.mjs
RUN chmod +x /docker-entrypoint.sh

# Verify the final image contains every required runtime asset.
RUN set -e; \
    test -s /app/apps/web/server.js; \
    test -d /app/apps/web/.next/static; \
    for asset in \
      public/react-xlsx/duke_sheets_wasm_bg.wasm \
      public/react-docx/docx_wasm_bg.wasm \
      public/pdfium/pdfium.wasm \
      public/maplibre/maplibre-gl-worker.mjs \
      public/maplibre/maplibre-gl-shared.mjs \
      public/emojibase/en/data.json \
      public/emojibase/en/messages.json \
      public/docs/index.html \
      public/docs/audit-actions/index.html \
      public/offline.html \
      public/sw.js \
    ; do \
      test -s "/app/apps/web/${asset}" || { \
        echo "Missing runtime asset: ${asset}" >&2; \
        exit 1; \
      }; \
    done

# Remove copied env files. Railway runtime env vars and the entrypoint rewrite
# mechanism must take precedence.
RUN rm -f \
    /app/.env \
    /app/apps/web/.env \
    /app/apps/web/.env.local \
    /app/apps/web/.env.production \
    /app/apps/web/.env.keys

# Optional security hardening: the runtime only needs node/sed/grep/find.
# Remove package-manager entry points from the production image.
RUN rm -rf \
    /usr/local/lib/node_modules/npm \
    /usr/local/lib/node_modules/corepack \
    /usr/local/bin/npm \
    /usr/local/bin/npx \
    /usr/local/bin/corepack \
    /usr/local/bin/pnpm \
    /usr/local/bin/yarn \
    /usr/local/bin/yarnpkg

# Verify the hardening did not remove the runtime binary.
RUN test -x /usr/local/bin/node && \
    test ! -x /usr/local/bin/npm && \
    test ! -x /usr/local/bin/corepack

USER nextjs

EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

ENTRYPOINT ["/docker-entrypoint.sh"]
