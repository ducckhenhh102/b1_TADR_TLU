# Thiết kế hệ thống Web Ôn thi Tiếng Anh Đầu ra B1 — Đại học Thủy Lợi (TLU)

**Ngày:** 2026-12-06  
**Trạng thái:** Đã hoàn thiện sau rà soát kỹ thuật — chờ phê duyệt

---

## 1. Mục tiêu & Lý do xây dựng (Intent & Why)

Sinh viên hệ Đại học Chính quy (ĐHCQ) trường Đại học Thủy Lợi (TLU) cần đạt chuẩn đầu ra tiếng Anh bậc 3 (tương đương B1) theo đề cương riêng của Bộ môn Tiếng Anh TLU. Hiện tại tài liệu ôn tập trong thư mục `TA/` đang rời rạc dưới dạng nhiều file PDF scan, file Word, ảnh chụp đề thi và file âm thanh `.wma`/`.mp3` khó học liên tục trên web.

Hệ thống số hóa toàn bộ kho học liệu TLU thành một **nền tảng ôn tập cố định có lộ trình rõ ràng theo từng phần**, giúp:
- **Người học (User)**: Bắt buộc đăng nhập để ôn tập theo lộ trình 5 chặng, làm bài trắc nghiệm/viết lại câu có chấm điểm tức thì, lưu tiến độ và câu làm sai; tự luyện chủ động phần Viết thư (80–100 từ) và Nói (10 chủ đề) bằng bộ công cụ đếm giờ, đếm từ, ghi âm nghe lại trên trình duyệt và đối chiếu bài mẫu; thi thử nghiêm ngặt 75 phút chuẩn phòng thi.
- **Quản trị viên (Admin)**: Kiểm soát tập trung việc đăng ký, đăng nhập, trạng thái tài khoản người dùng, theo dõi **tổng số user đang hoạt động real-time** và xem thống kê tiến độ ôn tập qua trang quản trị riêng.

---

## 2. Mục tiêu cụ thể, Ngoài phạm vi & Phản mục tiêu

### Goals (Mục tiêu)
1. **Bắt buộc đăng nhập**: Mọi nội dung học, làm bài, lộ trình, file audio/ảnh đề thi và dữ liệu cá nhân đều nằm sau cổng xác thực (JWT Access + Refresh Token).
2. **Lộ trình ôn tập 5 chặng cố định, bám sát đề cương TLU** (`B1_DHCQ_De_Cuong_Gui_SV.pdf`):
   - Chặng 1: Nền tảng Ngữ pháp & Từ vựng (10 chuyên đề trọng tâm + 120 câu luyện tập).
   - Chặng 2: Luyện Đọc hiểu 30 điểm (4 dạng bài chuẩn TLU).
   - Chặng 3: Luyện Nghe 20 điểm (12 bộ đề KET 5/6/7 đủ 3 phần).
   - Chặng 4: Luyện Viết 30 điểm (Viết lại câu 7 dạng + Viết thư 80–100 từ) & Nói 20 điểm (10 chủ đề chính thức).
   - Chặng 5: Thi thử viết tổng hợp 75 phút (80 điểm: Nghe 15' -> Đọc 30' -> Viết 30') theo chế độ nghiêm ngặt chuẩn phòng thi.
3. **Trang quản trị Admin riêng (`apps/admin`)**: Tập trung vào quản lý đăng ký/đăng nhập, kiểm soát tài khoản user (duyệt/khóa/mở/tạo/xóa/đặt lại mật khẩu), theo dõi **số user đang online real-time** và thống kê tiến độ/lịch sử đăng nhập.
4. **Chuẩn hóa học liệu một lần**: Chuyển đổi toàn bộ 24 file `.wma` sang `.mp3`, cắt ảnh câu hỏi Listening Part 1 từ PDF, số hóa câu hỏi/đáp án/giải thích từ `TA/` vào JSON seed và PostgreSQL.

### Non-Goals (Không làm trong giai đoạn này)
- **Không làm trang chỉnh sửa/tạo mới học liệu trong Admin** (tài liệu là cố định, cập nhật qua file dữ liệu/seed).
- Không tích hợp AI/LLM chấm bài Viết thư hoặc chấm phát âm Nói.
- Không thanh toán trực tuyến, bán khóa học hay đa trường học.
- Không lưu trữ file ghi âm Speaking của người học lên server lâu dài.
- Không dùng Redis/BullMQ, MinIO object storage hay stack giám sát hạ tầng (Prometheus/Grafana/Loki/Tempo).

### Anti-Goals (Những điều làm dự án thất bại dù code chạy được)
- **Không để lộ nội dung ôn tập hoặc file audio/ảnh đề thi khi chưa đăng nhập**.
- **Không để audio `.wma` lỗi không phát được trên trình duyệt**.
- **Không biến quy trình cài đặt/deploy thành gánh nặng** với quá nhiều service thừa.
- **Không khóa cứng lộ trình học (Chặng 1–4)** khiến sinh viên sắp thi không thể vào thẳng phần mình yếu (chỉ hiển thị thứ tự khuyến nghị và huy hiệu đạt chặng).

---

## 3. Ràng buộc kỹ thuật & Dữ liệu (Constraints)

1. **Dữ liệu Audio**: Kho `TA/` có 12 file `.mp3` (KET 5) và 24 file `.wma` (KET 6 & KET 7). Trình duyệt không phát được `.wma`, bắt buộc dùng `ffmpeg` chuyển 24 file `.wma` sang `.mp3` trong bước chuẩn bị tài nguyên.
2. **Dữ liệu PDF Scan & Ảnh chụp**:
   - Câu hỏi Listening Part 1 cần cắt bộ 3 bức tranh A/B/C cho từng câu thành ảnh tĩnh (`.png`/`.webp`).
   - Đề Nghe mẫu TLU (trang 10–11 trong file tổng hợp 90 trang) không có file âm thanh đi kèm trong `TA/`, nên Chặng 3 và Chặng 5 chỉ sử dụng 12 bộ đề KET 5/6/7 có đủ audio gốc.
   - `Key Ket 5` chỉ có ảnh đáp án (chỉ riêng `KET 5 - Test 1 - Part 1.txt` có transcript), còn KET 6 và KET 7 có đầy đủ transcript. Trường `transcript` phải cho phép `null` và UI ẩn tab Transcript khi bộ đề không có transcript gốc.
3. **Ghi âm trình duyệt**: Dùng Web `MediaRecorder` API (yêu cầu `HTTPS` hoặc `localhost`). Nếu người dùng không cấp quyền micro, giao diện vẫn hoạt động đầy đủ phần xem đề, chạy đồng hồ đếm giờ và đối chiếu bài mẫu.
4. **Kiến trúc tham chiếu (`cautruc.md`)**: Tách biệt `Backend/`, `Frontend/` (npm workspaces: `packages/ui`, `apps/user`, `apps/admin`), và `Infra/` (Docker Compose + Nginx).

---

## 4. Các phương án đã cân nhắc (Approaches)

1. **Phương án 1 — Theo khung `cautruc.md` bản tinh gọn (Đã chọn)**:
   - Giữ `Backend/` (Node.js ESM, Express 4, Prisma, PostgreSQL 16, Zod, Pino) + `Frontend/` (`packages/ui`, `apps/user` React+Vite, `apps/admin` React+Vite) + `Infra/` (Docker Compose, Nginx Gateway).
   - Bỏ Redis/BullMQ, MinIO, Next.js `apps/landing` tách rời và stack Grafana/Loki/Tempo; giữ cơ chế realtime nhẹ (SSE + heartbeat in-memory) riêng cho bộ đếm user online ở trang Admin.
   - *Lý do chọn*: Giữ kiến trúc tách User – Admin – Backend sạch sẽ đúng tinh thần `cautruc.md`, gọn nhẹ để phát triển nhanh và tập trung vào chất lượng học liệu TLU.
2. **Phương án 2 — Bám sát 100% nguyên bản `cautruc.md`**:
   - Dựng đầy đủ Redis, BullMQ, MinIO, Next.js Landing riêng và toàn bộ monitoring stack.
   - *Lý do loại*: Quá cồng kềnh và dư thừa với quy mô web tự luyện B1.
3. **Phương án 3 — Full-stack Next.js Monolith**:
   - Gộp tất cả vào một ứng dụng Next.js duy nhất.
   - *Lý do loại*: Không giữ được cấu trúc tách `Backend/` và `Frontend/apps/{user,admin}` như `cautruc.md`.

---

## 5. Kiến trúc hệ thống & Cấu trúc thư mục

```text
b1_TADR_TLU/
├── TA/                                  # Kho tài liệu gốc (giữ nguyên làm nguồn đối chiếu)
├── Backend/
│   ├── Dockerfile
│   ├── package.json
│   ├── prisma/
│   │   ├── schema.prisma                # PostgreSQL schema (User, Auth, Roadmap, QuestionBank, Attempts)
│   │   ├── migrations/
│   │   └── seed.js                      # Nạp tài khoản Admin mặc định + toàn bộ học liệu TLU cố định
│   ├── assets/                          # Audio .mp3 (đã convert) & ảnh Listening Part 1 đã cắt
│   └── src/
│       ├── index.js & app.js
│       ├── config/                      # env.js, db.js
│       ├── middleware/                  # authenticate.js (JWT + Cookie), authorize.js (USER/ADMIN), errorHandler.js
│       ├── lib/                         # presence.js (theo dõi user online real-time + SSE broadcast)
│       └── modules/
│           ├── auth/                    # Login, register, refresh token, logout, heartbeat, me
│           ├── roadmap/                 # Danh sách 5 chặng, module, tiến độ của user
│           ├── lessons/                 # Lý thuyết công thức, từ vựng, flashcard
│           ├── practice/                # Nộp bài luyện từng phần, chấm điểm, sổ tay câu sai
│           ├── mockExams/               # Đề thi thử 75 phút nghiêm ngặt, lưu bài làm & bảng điểm
│           ├── speaking/                # Danh sách 10 topic Speaking + bài mẫu
│           └── admin/                   # Dashboard KPI + SSE realtime online users, quản lý User & cài đặt đăng ký
├── Frontend/
│   ├── package.json                     # npm workspaces: packages/*, apps/*
│   ├── packages/
│   │   └── ui/                          # Design tokens, HTTP client, AuthContext, UI components dùng chung
│   └── apps/
│       ├── user/                        # React + Vite: Cổng đăng nhập, Dashboard lộ trình, Học & Thi thử
│       └── admin/                       # React + Vite: Dashboard real-time, Quản lý User & Cài đặt duyệt đăng ký
├── Infra/
│   ├── docker-compose.yml               # postgres + api + frontend-user + frontend-admin + gateway
│   └── nginx/gateway.conf               # Reverse proxy: `/` -> user, `/admin/` -> admin, `/api/` & `/assets/` -> api (hỗ trợ SSE)
└── scripts/
    └── prepare-assets/                  # Script convert .wma -> .mp3 bằng ffmpeg và cắt ảnh câu hỏi
```

---

## 6. Thiết kế chi tiết các phân hệ

### 6.1. Xác thực, Đăng ký & Theo dõi User Real-time
- **Bắt buộc đăng nhập**: Toàn bộ API học liệu (`/api/roadmap`, `/api/lessons`, `/api/practice`, `/api/mock-exams`, `/api/speaking`) và tài nguyên tĩnh (`/assets/*`) đều yêu cầu xác thực hợp lệ.
- **Thông tin đăng ký & đăng nhập**:
  - Đăng ký yêu cầu: `email` (bắt buộc, duy nhất), `fullName` (bắt buộc), `studentCode` (tùy chọn, duy nhất nếu nhập), `password` (bắt buộc).
  - Đăng nhập chấp nhận `email` hoặc `studentCode` kèm `password`.
- **Trạng thái tài khoản**: `PENDING` (chờ duyệt), `ACTIVE` (đang hoạt động), `SUSPENDED` (bị khóa).
- **Kiểm soát đăng ký**: Bảng `Setting` có cờ `require_user_approval` (mặc định `false` để vào học ngay; Admin có thể bật `true` để mọi tài khoản đăng ký mới ở trạng thái `PENDING` chờ Admin duyệt).
- **Bảo mật phiên & phục vụ media**: JWT Access Token gửi kèm `HttpOnly` cookie (`access_token`) giúp thẻ `<audio src>` và `<img src>` tự động đính kèm xác thực mà vẫn chặn tuyệt đối người chưa đăng nhập; Refresh Token lưu DB và bị thu hồi ngay khi Admin khóa tài khoản.
- **Theo dõi tổng số user đang hoạt động real-time**:
  - Client `apps/user` gửi `POST /api/auth/heartbeat` định kỳ (mỗi 30 giây) khi tab đang mở và gọi logout khi đăng xuất.
  - Backend duy trì bộ nhớ `presence.js` lưu danh sách user có hoạt động trong 60 giây gần nhất (kèm `userId`, `fullName`, `email`, `currentPath`, `lastSeenAt`).
  - Trang Admin kết nối **Server-Sent Events (`GET /api/admin/realtime/presence`)** để nhận cập nhật tức thì tổng số user đang online và danh sách user đang hoạt động mà không cần tải lại trang hay cài thêm Redis/Socket.IO.

### 6.2. Lộ trình ôn tập 5 chặng (User App — Học liệu cố định)

| Chặng | Tên chặng | Nội dung học & bài tập từ `TA/` | Cơ chế luyện tập & chấm |
|---|---|---|---|
| **1** | **Nền tảng Ngữ pháp & Từ vựng** | 16 điểm ngữ pháp & 10 nhóm từ vựng từ `ÔN TẬP TA` + `Noi_dung_on_tap_B1.docx`; 120 câu trắc nghiệm chia 10 chuyên đề từ `B1-Grammar & Vocabulary PRACTICE EXERCISES`. | Thẻ lý thuyết tóm tắt công thức (`AOPSASCOMP`, `When/While`, `Will/Be going to`, Collocations, Phrasal verbs...) + Quiz theo chuyên đề (10–20 câu/bài) + Flashcard từ vựng. |
| **2** | **Kỹ năng Đọc (30 điểm)** | **Part 1 (10 câu)**: Ngữ pháp/Từ vựng; **Part 2 (50 câu)**: Biển báo/tin nhắn từ `B1-READING_Part 1 PRACTICE EXERCISES`; **Part 3 & Part 4**: Bài đọc 200–250 từ & Cloze 120–150 từ từ đề mẫu & ảnh đề thật. | Luyện tách từng Part với giao diện chia 2 cột cho bài đọc dài; nộp bài xem điểm + giải thích tiếng Việt. |
| **3** | **Kỹ năng Nghe (20 điểm)** | **12 bộ test KET 5, KET 6, KET 7** (Test 1–4 mỗi quyển) đủ 3 phần: Part 1 (5 câu tranh A/B/C), Part 2 (Nối A–H), Part 3 (5 câu trắc nghiệm). | Trình phát `.mp3` có tua, chỉnh tốc độ (0.85x / 1.0x / 1.25x), đếm số lần nghe. Nộp bài xong mở đáp án + Transcript (với các bộ đề có transcript gốc trong `TA/`). |
| **4** | **Kỹ năng Viết (30đ) & Nói (20đ)** | **Viết Part 1**: 70+ câu chuyển đổi câu 7 dạng (`B1_WRITING PART 1`). **Viết Part 2**: Khung mẫu câu thư + các đề viết thư 80–100 từ & bài mẫu (`2. TA2-K62...`, `B1_Writing Sample TesT`). **Nói**: 10 chủ đề chính thức (`B1_Speaking_Topics...`) kèm câu trả lời mẫu (`ÔN TẬP TA`). | - *Viết lại câu*: Gõ tiếp vế gợi ý sẵn, chấm so khớp nhiều đáp án hợp lệ.<br>- *Viết thư*: Đồng hồ 20–30 phút, đếm từ real-time (báo xanh khi đạt 80–100 từ), gợi ý khung mẫu câu (ẩn/hiện), lưu bài viết vào DB để xem lại, đối chiếu bài mẫu.<br>- *Nói*: Chọn 1 trong 10 đề, chạy timer chuẩn (Part 1: 2', Part 2 chuẩn bị 30s + nói 3–4', Part 3: 3–4'), ghi âm `MediaRecorder` & phát lại giọng mình trên trình duyệt, đối chiếu bài mẫu Part 3. |
| **5** | **Thi thử viết 75 phút (80 điểm)** | 3–4 đề thi thử viết hoàn chỉnh **80 điểm** theo đúng đề cương TLU (Nghe 20đ + Đọc 30đ + Viết 30đ; phần Nói 20đ luyện riêng ở Chặng 4), ghép từ các đề mẫu, 5 ảnh đề thi thật, `B1 PRactice.docx` và audio KET. | **Chế độ nghiêm ngặt chuẩn phòng thi**: Khóa tuần tự từng phần theo đúng thời gian **Nghe 15' -> Đọc 30' -> Viết 30'**. Hết giờ từng phần tự động khóa và chuyển sang phần tiếp theo (không được quay lại). Trong phần Nghe, audio giới hạn phát chuẩn **tối đa 2 lần, không cho tua**. Nộp bài tự chấm phần Nghe + Đọc + Viết Part 1 (**tối đa 60 điểm tự động**) và lưu bài Viết Part 2 (20đ) để thí sinh tự đối chiếu bài mẫu. |

- **Quy tắc hoàn thành bài & "Đạt chặng"**:
  - Bài tự chấm (`QUIZ`, `READING`, `LISTENING`, `WRITING_TRANSFORM`): tính hoàn thành khi điểm cao nhất `bestScore >= 70%`.
  - Bài tự luyện (`THEORY`, `VOCAB`, `WRITING_LETTER`, `SPEAKING`): tính hoàn thành khi người học bấm **"Đánh dấu đã ôn xong"** (hoặc đã lưu bài viết thư / hoàn tất 1 lượt luyện nói).
  - **Đạt chặng**: Hoàn thành ≥ 70% số bài trong chặng (riêng Chặng 5: hoàn thành ít nhất 1 đề thi thử với điểm tự chấm ≥ 42/60).
- **Tính năng bổ trợ**:
  - **Sổ tay câu làm sai**: Tự động lưu các câu trắc nghiệm/viết lại câu làm sai để ôn lại; khi làm đúng lại sẽ đánh dấu đã khắc phục.
  - **Dashboard tiến độ cá nhân**: % hoàn thành 5 chặng, điểm thi thử tự chấm (`/60`), lịch sử các lần thi.

### 6.3. Trang Quản trị Admin (`apps/admin` — Chỉ kiểm soát User & Hoạt động)
1. **Tổng quan Real-time (Dashboard)**:
   - **Bộ đếm User đang hoạt động real-time** (cập nhật tức thì qua SSE) kèm danh sách user đang online và trang họ đang học.
   - Thẻ số liệu tổng hợp: Tổng số user, `ACTIVE`, `PENDING` (chờ duyệt), `SUSPENDED` (bị khóa), user đăng ký mới 7 ngày gần nhất, tổng lượt làm bài & lượt thi thử.
   - Biểu đồ phân bố tiến độ theo 5 chặng và điểm thi thử trung bình (`/60`).
2. **Quản lý Đăng ký & Tài khoản Người dùng (User Management)**:
   - Bảng danh sách user: tìm kiếm theo tên/email/mã SV, lọc theo trạng thái (`ACTIVE`/`PENDING`/`SUSPENDED`) và vai trò (`USER`/`ADMIN`), phân trang.
   - Thao tác: Tạo mới user (đơn lẻ), Duyệt đăng ký (`PENDING` -> `ACTIVE`), Khóa/Mở khóa (`SUSPENDED` <-> `ACTIVE`, đồng thời thu hồi token và ngắt phiên ngay lập tức), Đặt lại mật khẩu, Xóa user.
   - Xem chi tiết từng user: Thời điểm đăng ký, lần đăng nhập gần nhất (`lastLoginAt`), nhật ký đăng nhập gần đây, % hoàn thành 5 chặng và lịch sử điểm thi thử.
3. **Cài đặt Kiểm soát Đăng ký (System Settings)**:
   - Bật/tắt chế độ yêu cầu Admin duyệt khi có người đăng ký mới (`require_user_approval`).
   - Bật/tắt cho phép tự đăng ký mới (`allow_self_registration`, mặc định `true`; nếu tắt thì chỉ Admin mới tạo được tài khoản).

---

## 7. Mô hình dữ liệu chính (Prisma / PostgreSQL)

- **Người dùng, Xác thực & Kiểm soát**:
  - `User` (`id`, `email`, `passwordHash`, `fullName`, `studentCode`, `role` [`USER`|`ADMIN`], `status` [`PENDING`|`ACTIVE`|`SUSPENDED`], `lastLoginAt`, `createdAt`)
  - `RefreshToken` (`id`, `userId`, `tokenHash`, `expiresAt`, `revokedAt`, `createdAt`)
  - `LoginLog` (`id`, `userId`, `ipAddress`, `userAgent`, `status` [`SUCCESS`|`BLOCKED`], `createdAt`)
  - `Setting` (`key`, `value`)
- **Lộ trình & Học liệu cố định (Seeded)**:
  - `Stage` (`id`, `order`, `slug`, `title`, `description`, `passThreshold`) — 5 chặng
  - `Lesson` (`id`, `stageId`, `order`, `type` [`THEORY`|`VOCAB`|`QUIZ`|`READING`|`LISTENING`|`WRITING_TRANSFORM`|`WRITING_LETTER`|`SPEAKING`], `title`, `contentMarkdown`, `metadataJson`)
  - `Passage` (`id`, `lessonId`, `title`, `content`, `audioUrl`, `transcript`, `maxPlays`) — `transcript` nullable
  - `Question` (`id`, `lessonId`, `passageId`, `partType`, `order`, `prompt`, `mediaUrl`, `optionsJson`, `correctAnswer`, `acceptedAnswersJson`, `explanation`, `points`)
  - `MockExam` (`id`, `title`, `totalPoints` [=80], `maxAutoScore` [=60], `sectionsJson` [gồm 3 phần: Listening 15', Reading 30', Writing 30'])
- **Tiến độ & Lịch sử làm bài**:
  - `UserLessonProgress` (`userId`, `lessonId`, `status` [`NOT_STARTED`|`IN_PROGRESS`|`COMPLETED`], `bestScore`, `attemptsCount`, `lastPracticedAt`)
  - `Attempt` (`id`, `userId`, `lessonId`, `mockExamId`, `mode`, `currentSection`, `sectionDeadlinesJson`, `autoScore`, `maxAutoScore`, `answersJson`, `draftText`, `durationSeconds`, `submittedAt`)
  - `WrongQuestion` (`userId`, `questionId`, `wrongCount`, `lastWrongAt`, `resolvedAt`)

---

## 8. Các quyết định đã tự chốt để bạn rà soát (Author Calls)

1. **Gộp trang giới thiệu vào cổng đăng nhập của `apps/user`**: Không tách thêm app Next.js `apps/landing` thứ 3 để giảm bớt 1 container vận hành.
2. **Thang điểm Thi thử Chặng 5**: Chốt **80 điểm** cho bài thi Viết 75 phút (60đ tự chấm + 20đ Viết thư tự đối chiếu; Nói 20đ tách riêng ở Chặng 4) khớp hoàn toàn đề cương TLU.
3. **Phạm vi dữ liệu Nghe Chặng 3**: Sử dụng 12 bộ KET 5/6/7 có đủ audio gốc (không đưa đề Nghe mẫu TLU thiếu file audio); Transcript hiển thị cho KET 6, KET 7 và KET 5 Test 1 Part 1 (các phần KET 5 còn lại không có transcript gốc sẽ ẩn tab Transcript).
4. **Cơ chế Real-time Online Users**: Dùng **Heartbeat (30s) + Server-Sent Events (SSE)** lưu trạng thái trong bộ nhớ Express, nhẹ hơn nhiều so với dựng thêm Redis + Socket.IO nhưng vẫn cập nhật tức thì trên trang Admin.
5. **Quy tắc hoàn thành & mở khóa**: Bài tự chấm đạt ≥ 70% được tính hoàn thành; bài tự luyện bấm "Đánh dấu đã ôn xong"; Chặng đạt khi hoàn thành ≥ 70% bài trong chặng (không khóa cứng quyền xem chặng sau).
6. **Chấm Viết lại câu & Ghi âm Nói**: Viết lại câu so khớp chuẩn hóa nhiều đáp án hợp lệ + hiện lời giải; Ghi âm Nói dùng `MediaRecorder` lưu cục bộ trên trình duyệt để nghe lại đối chiếu bài mẫu.
7. **Định danh đăng nhập & tạo user**: Đăng ký dùng `email` + `fullName` + `password` (+ `studentCode` tùy chọn); đăng nhập bằng `email` hoặc `studentCode`; Admin tạo user đơn lẻ (kèm tùy chọn tắt/mở tự đăng ký và bật/tắt duyệt đăng ký).

---

## 9. Những phần giao lại cho bước Lập kế hoạch & Triển khai (Left to the Builder)

- Thiết kế chi tiết bảng màu, typography, layout responsive cụ thể của `packages/ui`, `apps/user`, `apps/admin`.
- Script tự động convert 24 `.wma` -> `.mp3` bằng `ffmpeg`, cắt ảnh Listening Part 1 từ PDF và xây dựng đầy đủ file dữ liệu JSON seed đối chiếu từ toàn bộ kho `TA/`.
- Chi tiết danh sách REST/SSE endpoints, Zod schemas, Dockerfile multi-stage và cấu hình Nginx gateway (`proxy_buffering off` cho SSE).
