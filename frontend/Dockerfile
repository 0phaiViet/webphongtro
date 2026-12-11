FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY frontend/package.json ./frontend/package.json
RUN npm ci
COPY frontend ./frontend
ARG VITE_USE_API=true
ARG VITE_API_BASE_URL=/api
ENV VITE_USE_API=${VITE_USE_API}
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
RUN npm --workspace @trovui/frontend run build

FROM nginx:alpine
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/frontend/dist /usr/share/nginx/html
EXPOSE 80
