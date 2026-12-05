


```text
du_an/
├── .github/
│   └── workflows/
│       ├── deploy.yml                       # Pipeline triển khai hệ thống
│       ├── docker-publish-backend.yml       # Build & publish Docker image Backend
│       └── docker-publish-frontend.yml      # Build & publish Docker image Frontend
├── Backend/                    # REST API, Realtime (Socket.IO), Queue (BullMQ), Prisma
├── Frontend/                   # Monorepo npm workspaces (User, Admin, Landing, UI)
├── Infra/                      # Docker Compose, Nginx Gateway & Monitoring stack
├── .gitignore
└── README.md
```

---

## 2. Backend (`Backend/`)

- **Công nghệ chính**: Node.js (`>=20`, ESM), Express 4, Prisma ORM (PostgreSQL 16), Redis 7 (`ioredis`), BullMQ, Socket.IO, MinIO (lưu trữ file S3), Nodemailer, Google APIs (backup Google Drive), Zod (validate), Pino (logging), OpenTelemetry & Prometheus (`prom-client`).

### 2.1. Cây thư mục

```text
Backend/
├── Dockerfile
├── package.json
├── .env.example
├── prisma/
│   ├── schema.prisma                        # Định nghĩa schema CSDL PostgreSQL
│   └── migrations/                          # 12 migration từ init đến card_priority
└── src/
    ├── index.js                             # Entry point khởi chạy server, socket, worker
    ├── app.js                               # Cấu hình Express app, middleware & gắn router
    ├── config/                              # Kết nối & cấu hình hệ thống
    │   ├── env.js                           # Biến môi trường
    │   ├── db.js                            # Prisma client & healthcheck
    │   ├── redis.js                         # Redis client & healthcheck
    │   └── minio.js                         # Kết nối MinIO object storage
    ├── db/
    │   ├── seed.js                          # Dữ liệu khởi tạo (roles, permissions, admin)
    │   └── demo-seed.js                     # Dữ liệu mẫu demo
    ├── lib/                                 # Tiện ích dùng chung
    │   ├── errors.js                        # Custom error classes
    │   ├── mailer.js                        # Gửi email (Nodemailer)
    │   ├── emailTemplates.js                # Mẫu email HTML
    │   ├── notifyPrefs.js                   # Tùy chọn thông báo người dùng
    │   └── position.js                      # Tính toán vị trí kéo-thả (fractional indexing)
    ├── middleware/                          # Middleware Express
    │   ├── authenticate.js                  # Xác thực JWT
    │   ├── authorize.js                     # Phân quyền RBAC
    │   ├── sanitize.js                      # Làm sạch dữ liệu đầu vào
    │   └── errorHandler.js                  # Xử lý lỗi tập trung & 404
    ├── modules/                             # Các module nghiệp vụ (controller/routes/schema/service)
    │   ├── activity/                        # Lịch sử hoạt động (board/card)
    │   ├── admin/                           # Quản trị hệ thống (users, workspaces, roles, audit, settings)
    │   ├── attachments/                     # Đính kèm tệp (MinIO)
    │   ├── auth/                            # Đăng nhập, đăng ký, JWT, refresh token, 2FA, reset password
    │   ├── backup/                          # Sao lưu CSDL/uploads/config & đồng bộ Google Drive
    │   ├── boards/                          # Quản lý bảng (board), thành viên, gắn sao, template
    │   ├── cards/                           # Quản lý thẻ (card), kéo thả, độ ưu tiên, trạng thái, hạn chót
    │   ├── checklists/                      # Checklist & checklist items trong thẻ
    │   ├── comments/                        # Bình luận trên thẻ
    │   ├── customFields/                    # Trường tùy chỉnh (text, number, date, checkbox, dropdown)
    │   ├── labels/                          # Nhãn màu cho board/card
    │   ├── landing/                         # API public cho trang Landing
    │   ├── lists/                           # Cột danh sách (list) & giới hạn WIP
    │   ├── me/                              # Hồ sơ cá nhân, cài đặt, phiên đăng nhập
    │   ├── notifications/                   # Thông báo người dùng
    │   ├── rbac/                            # Quản lý quyền (`perms.js`) & ghi log kiểm toán (`audit.js`)
    │   ├── reactions/                       # Biểu cảm emoji cho card/comment
    │   ├── search/                          # Tìm kiếm toàn hệ thống
    │   ├── users/                           # Tra cứu thông tin người dùng
    │   ├── workspaces/                      # Không gian làm việc (workspace) & link mời tham gia
    │   └── zalo/                            # Tích hợp Zalo Bot
    ├── observability/                       # Giám sát & theo dõi
    │   ├── tracing.js                       # OpenTelemetry tracing
    │   ├── metrics.js                       # Prometheus metrics (`/metrics`)
    │   ├── logger.js                        # Pino logger
    │   └── httpLogger.js                    # Ghi log HTTP request
    ├── queues/                              # Hàng đợi tác vụ nền (BullMQ)
    │   ├── connection.js                    # Kết nối Redis cho BullMQ
    │   ├── index.js                         # Khởi tạo queues & workers
    │   ├── email.queue.js & email.worker.js # Hàng đợi gửi email
    │   ├── backup.queue.js                  # Hàng đợi chạy backup định kỳ/thủ công
    │   └── reminders.js                     # Nhắc nhở hạn chót (due date)
    └── realtime/
        └── index.js                         # Socket.IO server cập nhật realtime
```

### 2.2. Các nhóm API chính (`src/app.js`)

| Prefix | Mô tả |
|---|---|
| `/health`, `/metrics` | Kiểm tra sức khỏe DB/Redis & xuất metrics cho Prometheus |
| `/api/auth` | Đăng ký, đăng nhập, refresh token, quên/đặt lại mật khẩu |
| `/api/me`, `/api/notifications` | Thông tin cá nhân, cài đặt & thông báo |
| `/api/workspaces`, `/api/boards`, `/api/lists`, `/api/cards` | Nghiệp vụ cốt lõi của Trello |
| `/api/comments`, `/api/labels`, `/api/checklists`, `/api/checklist-items` | Thành phần chi tiết trong thẻ |
| `/api/custom-fields`, `/api/attachments`, `/api/reactions`, `/api/search` | Trường tùy chỉnh, đính kèm, cảm xúc, tìm kiếm |
| `/api/admin`, `/api/admin/backup` | API quản trị hệ thống & sao lưu dữ liệu |
| `/api/landing`, `/api/backup`, `/api/zalo` | API công khai (landing, webhook/callback) |

### 2.3. Mô hình dữ liệu (`prisma/schema.prisma`)

- **Xác thực & Người dùng**: `User`, `RefreshToken`.
- **Phân quyền (RBAC & Audit)**: `Role`, `Permission`, `RolePermission`, `UserRole`, `AccessAudit`.
- **Workspace & Board**: `Workspace`, `WorkspaceInvite`, `Board`, `BoardMember`, `BoardStar`.
- **Danh sách & Thẻ**: `List`, `Card`, `CardMember`, `CardWatcher`, `Label`, `CardLabel`.
- **Chi tiết thẻ & Tương tác**: `Checklist`, `ChecklistItem`, `Comment`, `Reaction`, `Attachment`, `CustomField`, `CustomFieldValue`.
- **Hệ thống**: `Activity`, `Notification`, `Setting`, `BackupRun`.

---

## 3. Frontend (`Frontend/`)

Tổ chức theo mô hình **npm workspaces** gồm 1 package dùng chung và 3 ứng dụng độc lập:

```text
Frontend/
├── package.json                             # Workspaces: packages/*, apps/*
├── packages/
│   └── ui/                                  # Thư viện dùng chung giữa các app
│       └── src/
│           ├── api.js                       # HTTP client gọi API
│           ├── auth.jsx                     # Context/logic xác thực
│           ├── components.jsx               # UI components dùng chung
│           ├── permissions.js               # Helper kiểm tra quyền RBAC
│           ├── theme.jsx                    # Quản lý theme (sáng/tối)
│           ├── tokens.js                    # Design tokens (màu sắc, spacing...)
│           └── index.js
└── apps/
    ├── user/                                # SPA chính cho người dùng (React + Vite + Nginx)
    │   ├── Dockerfile & nginx.conf
    │   ├── vite.config.js
    │   └── src/
    │       ├── App.jsx & main.jsx
    │       ├── pages/                       # BoardView, CalendarView, Dashboard, Workspaces,
    │       │                                # WorkspaceBoards, Login, Register, ForgotPassword,
    │       │                                # ResetPassword, InviteAccept, Profile, PublicProfile,
    │       │                                # Settings, NotFound
    │       ├── components/                  # CardModal, CardTile, ListColumn, BoardTable,
    │       │                                # BoardMembers, WorkspaceMembers, LabelsManager,
    │       │                                # CustomFieldsManager, CommandPalette, GlobalShortcuts,
    │       │                                # ShortcutsModal, Markdown, MentionInput, NavBar,
    │       │                                # NotificationsBell, AuthShell
    │       └── lib/                         # api, socket, boardData, wsData, userData, searchData,
    │                                        # exportBoard, position, recentBoards, savedFilters, useHotkeys
    ├── admin/                               # SPA trang quản trị (React + Vite + Nginx)
    │   ├── Dockerfile & nginx.conf
    │   ├── vite.config.js
    │   └── src/
    │       ├── App.jsx & main.jsx
    │       ├── pages/                       # Dashboard, Users, Workspaces, WorkspaceDetail, Roles,
    │       │                                # Audit, Backup, Storage, Monitoring, Landing,
    │       │                                # SystemSettings, Settings, Profile, Setup, Login, NotFound
    │       ├── components/                  # Layout, RequirePermission, Table, PageSkeleton,
    │       │                                # UsersViews, WorkspacesViews, ViewSwitcher, ui
    │       └── lib/                         # api, settings, useDebounced, usePagination, useViewMode, version
    └── landing/                             # Trang giới thiệu sản phẩm (Next.js App Router)
        ├── Dockerfile & next.config.mjs
        ├── public/                          # Tài nguyên tĩnh (zalo-bot-qr.jpg)
        └── app/                             # layout.jsx, page.jsx, Header.jsx, Faq.jsx, content.js,
                                             # icons.jsx, tokens.js, globals.css, robots.js, sitemap.js
```

---

## 4. Hạ tầng & Giám sát (`Infra/`)

```text
Infra/
├── Makefile                                 # Lệnh tiện ích (`make dev`, `make health`, ...)
├── docker-compose.yml                       # Stack phát triển (build từ source local)
├── docker-compose.prod.yml                  # Stack production (kéo image đã build)
├── docker-compose.monitoring.yml            # Stack giám sát độc lập
├── .env.example & .env.monitoring.example
├── nginx/
│   └── gateway.conf                         # Reverse proxy định tuyến theo subdomain/host
└── monitoring/
    ├── prometheus.yml                       # Thu thập metrics
    ├── alertmanager.yml                     # Quản lý cảnh báo
    ├── loki-config.yml & promtail-config.yml# Thu thập & lưu trữ log tập trung
    ├── tempo.yml                            # Distributed tracing (OpenTelemetry)
    ├── rules/
    │   ├── infra.rules.yml                  # Alert rules hạ tầng
    │   └── slo.rules.yml                    # Alert rules SLO
    └── grafana/
        ├── dashboards/api-red-slo.json      # Dashboard RED & SLO cho API
        └── provisioning/                    # Tự động cấu hình datasources & dashboards
```

### Danh sách Service & Cổng kết nối (`docker-compose.yml`)

| Service | Cổng (Host:Container) | Vai trò |
|---|---|---|
| `gateway` (Nginx) | `80:80`, `443:443` | Edge gateway, reverse proxy định tuyến tới các app & MinIO |
| `frontend-user` | `8080:80` | Ứng dụng người dùng (SPA) |
| `frontend-admin` | `8081:80` | Ứng dụng quản trị (SPA) |
| `landing` | `3000:3000` | Trang Landing (Next.js) |
| `api` | `4000:4000` | Backend API + Socket.IO |
| `postgres` | Nội bộ (`backend`) | Cơ sở dữ liệu PostgreSQL 16 |
| `redis` | Nội bộ (`backend`) | Cache & hàng đợi BullMQ |
| `minio` | `9000:9000`, `9001:9001` | Lưu trữ file S3 API & MinIO Console |
| `createbuckets` | Job khởi tạo | Tự động tạo bucket `trello` trên MinIO |
