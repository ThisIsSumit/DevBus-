# One image for the API and the workers; the command decides which of them runs.
# Build from the repository root: docker build -f infra/Dockerfile -t devbus .
FROM node:22-slim AS build
RUN corepack enable
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile --filter @devbus/api... --filter @devbus/workers...
RUN pnpm --filter @devbus/api --filter @devbus/workers build
RUN pnpm --filter @devbus/api deploy --prod --legacy /out/api
RUN pnpm --filter @devbus/workers deploy --prod --legacy /out/workers

FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out .
COPY packages/db/migrations migrations
USER node
EXPOSE 3000
CMD ["node", "api/dist/server.js"]
