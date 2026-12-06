# TLU B1 Prep — Nền tảng ôn thi Chuẩn đầu ra Tiếng Anh B1 (Đại học Thủy lợi)

Ứng dụng web ôn thi Chuẩn đầu ra Tiếng Anh B1 (theo cấu trúc KET/PET TLU) gồm:
- **Backend API** (`Backend/`): Node.js 24 (ESM) + Express + Prisma v6 + PostgreSQL 16 + SSE Presence realtime.
- **User SPA** (`Frontend/apps/user/`): React 18 + Vite phục vụ sinh viên tại `/`.
- **Admin SPA** (`Frontend/apps/admin/`): React 18 + Vite phục vụ quản trị viên tại `/admin/`.
- **Nginx Gateway** (`Infra/nginx/gateway.conf`): Reverse proxy cổng `80` cho User SPA, Admin SPA, API, SSE (tắt proxy buffering) và media bảo vệ bằng cookie.

---

## 1. Chạy nhanh toàn bộ hệ thống bằng Docker Compose

Yêu cầu: Docker Desktop / Docker Engine đã khởi chạy.

```bash
docker compose -f Infra/docker-compose.yml up -d --build
```

Các địa chỉ truy cập sau khi khởi động:
- **Cổng học viên (User SPA):** http://localhost/
- **Cổng quản trị (Admin SPA):** http://localhost/admin/
- **Health check API:** http://localhost/api/health
- **PostgreSQL:** `localhost:5432` (DB `tlu_b1`, user `postgres`, password `postgres`)

> **Lưu ý cổng 80:** Nếu cổng `80` trên máy đang bận, bạn có thể đổi cổng bằng biến môi trường `GATEWAY_PORT=8080 docker compose -f Infra/docker-compose.yml up -d --build` (và chạy smoke test với `BASE_URL=http://localhost:8080 node scripts/smoke-test.mjs`).

Dừng hệ thống:

```bash
docker compose -f Infra/docker-compose.yml down
```

---

## 2. Tài khoản Quản trị mặc định (Seed)

Khi khởi chạy lần đầu, `prisma/seed.js` tự động tạo tài khoản Admin và dữ liệu 5 chặng học (KET/PET):

- **Email:** `admin@tlu.edu.vn`
- **Mật khẩu:** `Admin@123456`

---

## 3. Phát triển cục bộ (Local Dev)

1. Khởi động PostgreSQL:
   ```bash
   docker compose -f Infra/docker-compose.yml up -d postgres
   ```
2. Chạy Backend (`http://localhost:4000`):
   ```bash
   cd Backend
   npm ci
   npx prisma migrate deploy
   npm run prisma:seed
   npm run dev
   ```
3. Chạy Frontend (cài đặt một lần tại thư mục `Frontend/`):
   ```bash
   cd Frontend
   npm ci
   # User SPA tại http://localhost:5173
   npm run dev --workspace=@tlu-b1/user
   # Admin SPA tại http://localhost:5174/admin/
   npm run dev --workspace=@tlu-b1/admin
   ```

---

## 4. Lệnh kiểm thử (Tests & E2E Smoke Test)

- **Backend unit/integration tests:**
  ```bash
  cd Backend && npm test
  ```
- **Frontend tests (User & Admin):**
  ```bash
  cd Frontend && npm test
  ```
- **End-to-End Smoke Test (chạy qua Nginx Gateway trên Docker Compose):**
  ```bash
  node scripts/smoke-test.mjs
  ```
