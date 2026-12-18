# Faza 1: izgradnja statičkih datoteka
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# Faza 2: posluživanje preko Nginxa (HTTP i HTTPS), koji /api i /hubs prosljeđuje backendu
FROM nginx:1.31-alpine
RUN apk add --no-cache openssl && rm /etc/nginx/conf.d/default.conf
COPY nginx/templates/ /etc/nginx/templates/
COPY nginx/snippets/ /etc/nginx/snippets/
COPY nginx/15-ensure-certificate.sh /docker-entrypoint.d/
RUN sed -i 's/\r$//' /docker-entrypoint.d/15-ensure-certificate.sh /etc/nginx/snippets/* /etc/nginx/templates/* \
    && chmod +x /docker-entrypoint.d/15-ensure-certificate.sh
COPY --from=build /app/dist /usr/share/nginx/html
ENV HTTP_MODE=serve
EXPOSE 80 443
