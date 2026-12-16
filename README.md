<img src="frontend/src/assets/brand/visearch-logo-horizontal.png" alt="ViSearch" width="180">

# ViSearch

ViSearch là hệ thống lưu trữ và tìm kiếm ảnh thông minh. Người dùng có thể tìm bằng ảnh mẫu, câu mô tả tiếng Việt hoặc từ khóa xuất hiện trong ảnh.

## Tính năng

- Tìm ảnh tương tự, tìm theo mô tả và tìm chữ trong ảnh bằng OCR.
- Tải ảnh và clip ngắn theo lô, theo dõi trạng thái lập chỉ mục.
- Xem **Kho ảnh của tôi**, lọc theo ngày tải lên và cuộn để xem thêm.
- Khám phá ảnh được gợi ý trên trang chủ.

## Công nghệ và kiến trúc

| Thành phần | Công nghệ |
| --- | --- |
| Giao diện | React, TypeScript, Vite |
| API và lập chỉ mục | Spring Boot, RabbitMQ |
| Xử lý ảnh và văn bản | FastAPI, SigLIP 2, EasyOCR |
| Lưu trữ và truy vấn | PostgreSQL, MinIO, Qdrant, Elasticsearch |
| Khởi chạy | Docker Compose |

```mermaid
flowchart LR
    UI["React"] --> API["Backend API"]
    API --> DB["PostgreSQL"]
    API --> OBJ["MinIO"]
    API --> AI["FastAPI"]
    API --> VEC["Qdrant"]
    API --> TXT["Elasticsearch"]
    API --> MQ["RabbitMQ"]
    MQ --> WK["Worker lập chỉ mục"]
    WK --> AI
    WK --> DB
    WK --> OBJ
    WK --> VEC
    WK --> TXT
```

## Chạy cục bộ

Cần Docker và Docker Compose. Từ thư mục gốc, sao chép `.env.example` thành `.env`, rồi chỉnh các giá trị cấu hình nếu cần.

```sh
docker compose up -d --build
```

Mở [ViSearch](http://localhost:3000) và đăng ký tài khoản. Lần chạy đầu có thể mất thêm thời gian để tải mô hình AI.

Xem thêm [hướng dẫn triển khai trên EC2](docs/deploy-ec2.md).

## Tài liệu đồ án

Kết quả thực nghiệm trong báo cáo được ghi nhận với [bản mã nguồn dùng để đánh giá](https://github.com/tieucode/Visual-Search-Engine/tree/1bec28b538e10a805bd7cb36f0c9106ebcc476d8).

- [Báo cáo đồ án R2 (PDF)](https://drive.google.com/file/d/1drT5FnSsgzXkrV3DheauRgpI9hf20j_E/view)
- [Bộ minh chứng thực nghiệm R2 (ZIP)](https://drive.google.com/file/d/170bL5GTEwWZfGOJx79KQTydtD_WRBzQh/view)
