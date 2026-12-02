FROM node:lts-alpine
WORKDIR /app
COPY index.html server.mjs ./
USER node
EXPOSE 3000
CMD ["node", "server.mjs"]
