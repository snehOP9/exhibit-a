FROM node:24.24.0-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202
WORKDIR /srv/apps/web
ENV NEXT_TELEMETRY_DISABLED=1 API_ORIGIN=http://api:8000
COPY apps/web/package*.json ./
RUN npm install -g npm@11.20.0 && npm ci --no-fund --no-audit
COPY apps/web .
COPY config /srv/config
RUN npm run generate && npm run build && chown -R node:node .next
USER node
CMD ["npm","run","start","--","--hostname","0.0.0.0"]
