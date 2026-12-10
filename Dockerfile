FROM node:26.15.0-alpine AS dependencies

RUN npm install --global pnpm@12.23.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM dependencies AS development
COPY tsconfig.json ./
COPY src ./src
USER node
CMD ["pnpm", "dev"]

FROM dependencies AS build
COPY tsconfig.json ./
COPY src ./src
RUN pnpm build

FROM dependencies AS runtime-dependencies
RUN pnpm install --prod --frozen-lockfile --ignore-scripts

FROM node:26.15.0-alpine AS runtime
WORKDIR /app
COPY --from=runtime-dependencies --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/package.json ./
COPY --from=build --chown=node:node /app/dist ./dist
USER node
CMD ["node", "dist/server.js"]
