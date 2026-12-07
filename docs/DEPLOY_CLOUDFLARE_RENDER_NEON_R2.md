# Hướng dẫn Deploy Production: Cloudflare Pages + R2 + Neon + Render

Kiến trúc triển khai chuẩn:
- **Database:** [Neon.tech](https://neon.tech) (PostgreSQL miễn phí)
- **File Audio KET 5:** **Cloudflare R2** (10GB miễn phí, không tính phí băng thông)
- **Backend API:** [Render.com](https://render.com) (Singapore region, file `render.yaml` đã cấu hình sẵn)
- **Frontend (User `/` + Admin `/admin/`):** **Cloudflare Pages** (tự proxy `/api/*` và `/assets/*` về Render nên cookie đăng nhập cùng domain 100%, chạy mượt trên cả iPhone Safari lẫn Chrome)

---

## Bước 1: Tạo Database trên Neon
1. Đăng nhập [console.neon.tech](https://console.neon.tech) → **Create Project** (chọn region **Singapore — `aws-ap-southeast-1`** cho nhanh tại Việt Nam).
2. Vào mục **Connection Details** → chọn **Direct connection** (hoặc Pooled) → copy chuỗi `DATABASE_URL` dạng:
   ```text
   postgresql://neondb_owner:xxxx@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
   ```

---

## Bước 2: Upload Audio KET 5 lên Cloudflare R2
1. Vào **Cloudflare Dashboard → R2 Object Storage → Create bucket** (ví dụ đặt tên `tlu-b1-assets`).
2. Vào tab **Settings** của bucket → bật **Public Development URL** (hoặc gắn custom domain như `cdn.tenmien.com`), copy link public dạng:
   ```text
   https://pub-xxxxxxxxxxxx.r2.dev
   ```
3. Upload toàn bộ thư mục `Backend/assets/audio/` lên bucket sao cho đường dẫn trên R2 giữ nguyên cấu trúc:
   ```text
   audio/ket-5/test-1-part-1.mp3
   audio/ket-5/test-1-part-2.mp3
   ...
   ```
   *(Có thể kéo thả trực tiếp thư mục `audio` trên giao diện Cloudflare R2 hoặc dùng `wrangler r2 object put`.)*

---

## Bước 3: Deploy Backend lên Render.com
1. Đăng nhập [dashboard.render.com](https://dashboard.render.com) bằng GitHub → **New + → Blueprint**.
2. Chọn repo **`ducckhenhh102/b1_TADR_TLU`** (Render sẽ tự đọc file [`render.yaml`](../render.yaml)).
3. Điền các biến môi trường bắt buộc khi Render hỏi:
   - `DATABASE_URL`: chuỗi Neon vừa copy ở Bước 1.
   - `R2_PUBLIC_URL`: link public R2 ở Bước 2 (ví dụ `https://pub-xxxxxxxxxxxx.r2.dev`).
   - `CORS_ORIGIN`: link Cloudflare Pages của bạn (ví dụ `https://b1-tlu.pages.dev` — có thể điền tạm rồi cập nhật lại sau Bước 4).
   - `ADMIN_DEFAULT_EMAIL`: email quản trị riêng của bạn (không nên dùng `admin@tlu.edu.vn`).
   - `ADMIN_DEFAULT_PASSWORD`: mật khẩu mạnh >= 12 ký tự.
4. Bấm **Apply** → chờ ~2 phút cho Render build, tự động chạy `prisma migrate deploy` + `prisma db seed` và bật server.
5. Copy URL Backend của Render, dạng:
   ```text
   https://tlu-b1-api.onrender.com
   ```
   Kiểm tra thử `https://tlu-b1-api.onrender.com/api/health` trả về `{"status":"ok","db":"up"}` là xong!

---

## Bước 4: Deploy Frontend (User + Admin) lên Cloudflare Pages
1. Vào **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
2. Chọn repo **`ducckhenhh102/b1_TADR_TLU`**, thiết lập Build settings:
   - **Root directory:** `Frontend`
   - **Build command:** `npm run build:pages`
   - **Build output directory:** `dist`
3. Thêm **Environment variable** (cho cả Production & Preview):
   - `BACKEND_URL` = `https://tlu-b1-api.onrender.com` *(URL Render ở Bước 3, không có dấu `/` ở cuối)*
   - `NODE_VERSION` = `22`
4. Bấm **Save and Deploy** → sau ~1 phút bạn sẽ có link web chính thức:
   - Trang học viên: `https://<ten-du-an>.pages.dev`
   - Trang quản trị: `https://<ten-du-an>.pages.dev/admin/`
5. Quay lại **Render → Environment** cập nhật `CORS_ORIGIN` đúng bằng `https://<ten-du-an>.pages.dev` (nếu có tên miền riêng thì thêm cả 2, cách nhau bằng dấu phẩy).
