FROM node:24-alpine AS build
WORKDIR /app

# postinstall generates the API config, so its script must exist before npm ci.
COPY package.json package-lock.json ./
COPY tools/generate-api-config.mjs ./tools/generate-api-config.mjs
RUN npm ci

COPY angular.json tsconfig.json tsconfig.app.json .postcssrc.json ./
COPY src ./src
COPY public ./public

ARG API_BASE_URL=https://identity.shobizai.com
RUN API_BASE_URL="$API_BASE_URL" npm run build -- --configuration production

FROM nginx:stable-alpine AS runtime
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/event-organisation/browser /usr/share/nginx/html

EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1/index.html || exit 1

CMD ["nginx", "-g", "daemon off;"]
