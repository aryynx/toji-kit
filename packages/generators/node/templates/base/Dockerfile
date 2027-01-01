FROM node:26-alpine
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install --omit=dev
COPY src ./src
ENV APP_ENV=production HOST=0.0.0.0
USER node
EXPOSE __PORT__
HEALTHCHECK CMD wget -qO- http://127.0.0.1:__PORT__/health || exit 1
CMD ["node", "src/server.ts"]
