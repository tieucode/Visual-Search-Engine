# Visual Search Engine

Hệ thống lưu trữ hình ảnh và tìm kiếm thông minh hỗ trợ 3 phương thức:
1. **Image by Image**: Tìm kiếm hình ảnh tương đồng dựa trên đặc trưng hình ảnh.
2. **Image by Text (Semantic)**: Tìm kiếm hình ảnh dựa trên câu mô tả ngôn ngữ tự nhiên.
3. **Image by Text (OCR)**: Tìm kiếm hình ảnh có chứa văn bản khớp từ khóa.

---

## 🏗 Cấu Trúc Dự Án

```
Visual-Search-Engine/
├── frontend/                        # React + Vite + TypeScript
│   ├── public/                      # Static assets
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   │   ├── common/              # Shared UI components
│   │   │   ├── layout/              # Header, Sidebar, Footer...
│   │   │   └── search/              # Search bars, image grids...
│   │   ├── pages/
│   │   │   ├── SearchPage/
│   │   │   └── UploadPage/
│   │   ├── hooks/                   # Custom React hooks
│   │   ├── services/                # API calls
│   │   ├── types/                   # TypeScript interfaces/types
│   │   └── utils/                   # Helpers
│   ├── Dockerfile
│   ├── nginx.conf
│   └── package.json
│
├── backend/                         # Java Spring Boot Core
│   ├── src/main/java/com/visualsearch/
│   │   ├── client/                  # HTTP Client gọi AI Service
│   │   ├── config/                  # Security, MinIO and application config
│   │   ├── controller/              # REST Controllers
│   │   ├── dto/                     # Data Transfer Objects
│   │   ├── entity/                  # JPA entities, including indexing job outbox
│   │   ├── exception/               # Global exception handlers
│   │   ├── mapper/                  # Entity <-> DTO mappers
│   │   ├── service/                 # Business logic
│   │   ├── messaging/               # Message outbox data flow
│   │   ├── repository/              # JPA repositories
│   │   └── util/                    # Utilities
│   ├── src/main/resources/          # application.yml
│   ├── Dockerfile
│   └── pom.xml
│
├── indexing-service/                # Java Spring Boot background worker
│   ├── src/main/java/               # Consumer, processor, clients, persistence
│   ├── src/main/resources/          # Cấu hình độc lập của worker
│   ├── Dockerfile
│   └── pom.xml
│
├── ai-service/                      # Python FastAPI (AI Processing)
│   ├── app/
│   │   ├── api/v1/endpoints/        # Embedding & OCR endpoints
│   │   ├── core/                    # App configuration & settings
│   │   ├── models/                  # SigLIP & EasyOCR model loaders
│   │   ├── schemas/                 # Pydantic schemas
│   │   └── services/                # AI embedding & OCR logic
│   ├── requirements.txt
│   └── Dockerfile
│
├── docker-compose.yml               # Full stack trên một máy
├── docker-compose.dev.yml           # Local development overrides
├── docker-compose.ec2.yml           # Override cho EC2 chính
├── docker-compose-worker.yml        # Indexing và AI trên từng EC2 worker
└── .env.example                     # Environment variables template
```

---

## 🚀 Khởi Động Với Docker Compose

### 1. Cấu hình biến môi trường
```bash
cp .env.example .env
```

### 2. Khởi chạy toàn bộ hệ thống
```bash
docker compose up -d
```

Backend là schema owner duy nhất và chạy với `ddl-auto=update`. Indexing Service chỉ
kiểm tra schema bằng `ddl-auto=validate`. Backend ghi job indexing vào
`indexing_job_outbox` trong cùng transaction với ảnh và trạng thái `image_index`.
Indexing Service claim các job này rồi publish lên RabbitMQ; vì vậy worker cần cùng
database với backend. Ở lần triển khai đầu tiên trên database trống, hãy khởi động
Backend một lần để tạo schema trước khi scale worker.

Backend không cần kết nối RabbitMQ để phát job upload. Nếu RabbitMQ hoặc worker tạm
thời không sẵn sàng, các job vẫn nằm trong outbox để worker publish lại sau.

Khi nâng cấp từ worker dùng URL ký sẵn, dừng các worker cũ và chạy
`backend/src/main/resources/schema.sql` trên PostgreSQL hiện có trước khi khởi động
worker mới. Sau đó cập nhật backend. Backend cũng chạy script này khi khởi động.
Worker đọc object key từ `images.path` và ký URL MinIO tại mỗi lần tải, kể cả
với message cũ còn trong queue. Worker cần cùng bucket, endpoint, region và
thông tin truy cập MinIO như backend.

Batch upload nhận ảnh, GIF và MP4 H.264. GIF/MP4 giới hạn 20 MiB, 30 giây
và 8.847.360 pixel, với mỗi chiều tối đa 4096 pixel.
Khi chạy backend và worker ngoài Docker, cài `ffmpeg` và `ffprobe` trên `PATH`.
Khi nâng cấp, dừng các worker cũ rồi cập nhật AI Service và backend. Sau khi
backend chạy migration PostgreSQL, khởi động worker mới. Worker ghi vector clip vào
`${QDRANT_COLLECTION}_clips` và ảnh đại diện vào bucket thumbnail. Ảnh và clip
được xếp chung trong tìm kiếm ngữ nghĩa, tìm bằng ảnh và gợi ý.

Để chạy bốn worker độc lập, mỗi worker xử lý tuần tự một message:

```bash
docker compose up -d --scale indexing-service=4
```

Indexing Service không có `container_name`, vì vậy Docker Compose có thể scale. Mỗi
replica dùng manual ACK, `prefetch=1`, concurrency `1`; RabbitMQ phân phối tối đa bốn
message song song trên toàn cụm.

Retry dùng queue TTL 15 phút rồi dead-letter trở lại queue chính. Header AMQP nội bộ
`x-retry-attempt` là số lần retry đã thực sự bắt đầu, tối đa `3`. Khi AI circuit đang
mở, message vẫn được trì hoãn nhưng không tăng header và không tăng
`image_index.retry_count`.

Message nghiệp vụ chỉ có dạng:

```json
{
  "images": [
    { "imageId": "uuid" }
  ]
}
```

Worker gọi `POST /api/v1/indexing/batch` cho ảnh và `POST /api/v1/indexing/batch/embeddings`
cho frame clip. Cả hai nhận multipart với các field lặp `imageIds` và `images`.
AI trả kết quả theo `imageId`. Endpoint cho frame clip chỉ chạy embedding.

Hai list multipart được ghép theo cùng vị trí. Response tối thiểu:

```json
{
  "results": [
    {
      "imageId": "uuid",
      "status": "SUCCESS",
      "embedding": [0.1, 0.2],
      "ocr": []
    },
    {
      "imageId": "uuid",
      "status": "FAILED",
      "error": {
        "code": "AI_ERROR",
        "message": "reason",
        "retryable": true
      }
    }
  ]
}
```

`retry_count` là số lần retry đã thực sự bắt đầu, không phải tổng số lần xử lý.
Lần xử lý đầu tiên có giá trị `0`; lỗi ảnh vĩnh viễn luôn kết thúc với giá trị `0`.

### 3. Danh sách các Service và Cổng kết nối

| Dịch vụ | Địa chỉ / Cổng | Mô tả |
|---|---|---|
| **Frontend** | `http://localhost:3000` | Giao diện React SPA |
| **Backend API** | `http://localhost:8080` | Spring Boot REST API |
| **Indexing Service** | nội bộ `8081` | Background worker; health tại `/health` |
| **AI Service** | `http://localhost:8000/docs` | FastAPI Swagger Documentation |
| **PostgreSQL** | `localhost:5432` | Cơ sở dữ liệu quan hệ |
| **Qdrant** | `http://localhost:6333/dashboard` | Vector Database Web UI |
| **Elasticsearch** | `http://localhost:9200` | OCR keyword search index |
| **MinIO Console** | `http://localhost:9001` | Quản lý Object Storage |
| **RabbitMQ Management** | `http://localhost:15672` | RabbitMQ Web Management Dashboard (user: `guest`, pass: `guest`) |

## Triển khai trên EC2

Chạy frontend, backend, AI phục vụ tìm kiếm và các dịch vụ dữ liệu trên EC2 chính. Chạy
`docker-compose-worker.yml` trên từng EC2 worker trong cùng VPC. Xem
[hướng dẫn triển khai EC2](docs/deploy-ec2.md) để cấu hình mạng, biến môi trường,
lưu trữ và xác minh bằng IP.

## 🔐 Xác thực API

Backend sử dụng JWT access token duy nhất; không phát hành hay hỗ trợ refresh token. Token mặc định hết hạn sau 24 giờ (`JWT_EXPIRATION_MS=86400000`). Đặt một `JWT_SECRET` dài ít nhất 32 ký tự trong `.env` trước khi khởi động backend.

- Swagger UI: `http://localhost:8080/swagger-ui.html`
- Đăng ký: `POST /api/auth/register`
- Đăng nhập: `POST /api/auth/login`
- Upload: `POST /api/batches/{batchId}/images?isLast=false` (chọn ảnh tại trường `files` trong Swagger)
- Với API yêu cầu xác thực, gửi header: `Authorization: Bearer <accessToken>`

Swagger đã khai báo Bearer authentication cho các API cần bảo vệ. Dùng nút **Authorize** để dán access token sau khi đăng ký hoặc đăng nhập.

Mọi API trả về cùng cấu trúc: `{ "status": 200, "message": "...", "timestamp": "...", "data": { ... } }`. Payload riêng của từng API luôn nằm trong `data`.

## Tìm kiếm bằng ảnh

- Tìm mới: `POST /api/search/image?size=40`, multipart field `file`.
- Cuộn tải thêm: `GET /api/search/image/{searchId}/results?cursor=<nextCursor>`.
- Mỗi lần tìm mới tạo một lịch sử; tải thêm giữ nguyên `searchId`, không tạo thêm lịch sử.

Xem [API contract, cấu hình và hướng dẫn infinite scroll](docs/search-by-image.md).

## Tìm kiếm bằng mô tả

- Tìm mới: `POST /api/search/text?size=40`, JSON `{ "text": "A house beside a lake" }`.
- Cuộn tải thêm: `GET /api/search/text/{searchId}/results?cursor=<nextCursor>`.
- Dùng AI text embedding và cùng luồng Qdrant/cursor với tìm bằng ảnh.

Xem [API contract và tích hợp frontend](docs/search-by-text.md).
