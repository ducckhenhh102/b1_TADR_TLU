FROM node:24-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/ui/package.json ./packages/ui/
COPY apps/user/package.json ./apps/user/
COPY apps/admin/package.json ./apps/admin/

RUN npm ci

COPY packages/ui ./packages/ui
COPY apps/user ./apps/user

RUN npm run build --workspace=@tlu-b1/user

FROM nginx:1.27-alpine

COPY apps/user/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/user/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
