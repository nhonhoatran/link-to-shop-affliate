# Build from the repo root: docker build -f apps/ai-worker/Dockerfile .
FROM node:24-bookworm-slim AS builder
ENV PNPM_HOME=/pnpm CI=true
RUN corepack enable
WORKDIR /repo

COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/codex-runner/package.json packages/codex-runner/
COPY apps/ai-worker/package.json apps/ai-worker/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter @under30ss/ai-worker...

COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY packages/codex-runner packages/codex-runner
COPY apps/ai-worker apps/ai-worker
RUN pnpm --filter @under30ss/shared run build \
    && pnpm --filter @under30ss/codex-runner run build \
    && pnpm --filter @under30ss/ai-worker run build
RUN pnpm install --frozen-lockfile --prod --filter @under30ss/ai-worker...

FROM node:24-bookworm-slim AS runtime
# Pinned on purpose: Codex flags and event formats change between releases. Bump together with the fake-codex fixture.
ARG CODEX_VERSION=0.169.1
ENV NODE_ENV=production PORT=4100
# The slim image has no CA bundle; the native Codex binary (unlike Node) needs it for every HTTPS call.
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
RUN npm install -g @openai/codex@${CODEX_VERSION} && npm cache clean --force
WORKDIR /repo
COPY --from=builder /repo/node_modules ./node_modules
COPY --from=builder /repo/packages/shared/package.json ./packages/shared/package.json
COPY --from=builder /repo/packages/shared/dist ./packages/shared/dist
COPY --from=builder /repo/packages/shared/node_modules ./packages/shared/node_modules
COPY --from=builder /repo/packages/codex-runner/package.json ./packages/codex-runner/package.json
COPY --from=builder /repo/packages/codex-runner/dist ./packages/codex-runner/dist
COPY --from=builder /repo/packages/codex-runner/node_modules ./packages/codex-runner/node_modules
COPY --from=builder /repo/apps/ai-worker/package.json ./apps/ai-worker/package.json
COPY --from=builder /repo/apps/ai-worker/dist ./apps/ai-worker/dist
COPY --from=builder /repo/apps/ai-worker/node_modules ./apps/ai-worker/node_modules
USER node
WORKDIR /repo/apps/ai-worker
EXPOSE 4100
CMD ["node", "dist/server.js"]
