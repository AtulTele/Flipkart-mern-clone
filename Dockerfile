FROM node:22-bookworm-slim

WORKDIR /app

ENV NODE_ENV=production

COPY package*.json ./

RUN npm ci --omit=dev \
    && npm cache clean --force \
    && rm -rf \
       /usr/local/lib/node_modules/npm \
       /usr/local/lib/node_modules/corepack \
       /usr/local/bin/npm \
       /usr/local/bin/npx \
       /usr/local/bin/corepack \
       /root/.npm

COPY --chown=node:node server.js ./
COPY --chown=node:node backend ./backend
COPY --chown=node:node frontend/build ./frontend/build

USER node

EXPOSE 4000

CMD ["node", "server.js"]
