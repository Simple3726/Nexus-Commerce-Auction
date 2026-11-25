# =========================================================================
# Stage 1: Build React + Vite static bundle
# =========================================================================
FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
ARG VITE_API_BASE_URL=/api/v1
ARG VITE_GOOGLE_CLIENT_ID=551946192972-t45l59s0nc1scgtat1qc5dhmere3bafm.apps.googleusercontent.com
ARG VITE_GOOGLE_MAPS_API_KEY=""
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
ENV VITE_GOOGLE_CLIENT_ID=${VITE_GOOGLE_CLIENT_ID}
ENV VITE_GOOGLE_MAPS_API_KEY=${VITE_GOOGLE_MAPS_API_KEY}
RUN npm run build

# =========================================================================
# Stage 2: Nginx Static SPA Server (:80)
# =========================================================================
FROM nginx:1.27-alpine

RUN rm -f /etc/nginx/conf.d/default.conf
COPY nginx.spa.conf /etc/nginx/conf.d/default.conf
COPY nginx-runtime-config.sh /docker-entrypoint.d/40-nexus-runtime-config.sh
RUN chmod +x /docker-entrypoint.d/40-nexus-runtime-config.sh
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
