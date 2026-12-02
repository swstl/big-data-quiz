FROM node:lts-alpine
# fonts for the diagram images sent to Discord
RUN apk add --no-cache font-dejavu
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY index.html server.mjs ./
USER node
EXPOSE 3000
CMD ["node", "server.mjs"]
