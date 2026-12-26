FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json ./
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci
COPY backend/tsconfig.json backend/tsconfig.build.json ./
COPY backend/src ./src
RUN npm run build -- --project tsconfig.build.json && npm prune --omit=dev

FROM node:24-bookworm-slim
WORKDIR /app/backend
ENV NODE_ENV=production
COPY --from=build /app/package.json /app/package.json
COPY --from=build /app/backend/package.json ./
COPY --from=build /app/backend/node_modules ./node_modules
COPY --from=build /app/backend/dist ./dist
USER node
EXPOSE 5000
CMD ["npm", "start"]
