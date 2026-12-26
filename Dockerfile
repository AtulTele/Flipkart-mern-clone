
FROM node:22-bookworm-slim

WORKDIR /app

ENV NODE_ENV=production

COPY package*.json ./

RUN npm ci --omit=dev

COPY server.js ./
COPY backend ./backend
COPY frontend/build ./frontend/build

EXPOSE 4000

CMD ["npm", "start"]
