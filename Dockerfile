# Bundle the Discord Embedded App SDK for the browser (only the page inside Discord loads it)
FROM node:lts-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci && npm run build

FROM node:lts-alpine
# fonts for the diagram images in link previews
RUN apk add --no-cache font-dejavu
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=build /app/sdk.js ./
COPY index.html server.mjs ./
USER node
EXPOSE 3000
CMD ["node", "server.mjs"]
