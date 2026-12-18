FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY sync-worker.mjs ./
USER node
CMD ["node", "sync-worker.mjs"]
