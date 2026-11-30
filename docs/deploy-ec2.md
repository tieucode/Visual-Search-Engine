# Triển khai Visual Search Engine trên EC2

EC2 chính chạy Nginx, frontend, backend, PostgreSQL, RabbitMQ, MinIO, Qdrant và
Elasticsearch. Mỗi EC2 worker chạy một `indexing-service` và một `ai-service`.
Tất cả worker dùng cùng database, queue và object storage trên máy chính.

## Chuẩn bị máy và mạng

- Dùng Linux x86-64 với Docker Engine và Docker Compose plugin từ **2.24.4**.
  Clone cùng một commit trên mọi máy. Kiểm tra quota của Region và credit
  còn lại trước khi khởi chạy thêm worker.
- Đặt các máy trong cùng VPC. Dùng địa chỉ IPv4 private của từng EC2 trong
  các biến `MAIN_PRIVATE_IP` và `WORKER_PRIVATE_IP`. Chọn một worker để phục
  vụ AI cho các truy vấn tìm kiếm của backend bằng `SEARCH_AI_BASE_URL`.
- Lưu dữ liệu Docker của máy chính trên EBS. Với máy mới, có thể dùng EBS
  root volume đủ dung lượng hoặc cấu hình Docker `data-root` trên EBS riêng
  trước khi khởi tạo Docker volumes. Cấu hình giữ data volume khi terminate
  và sao lưu dữ liệu. Không chạy `docker compose down -v` nếu cần giữ dữ liệu.
- Trên EC2 chính, kiểm tra `sysctl vm.max_map_count`. Elasticsearch 8.15 cần
  giá trị tối thiểu `262144`. Nếu thấp hơn, đặt giá trị này trong
  `/etc/sysctl.d/99-visual-search.conf` và nạp bằng `sudo sysctl --system`.
- Worker cần tải Docker image và tải SigLIP/EasyOCR ở lần đầu. Cấp đường
  tải ra Internet có kiểm soát hoặc nạp sẵn image đã build và cache model.
  Cache giữ trên Docker volume của mỗi worker. Đặt `HF_HUB_OFFLINE=1` trong
  file môi trường của worker nếu đã nạp đủ file model và worker chạy không
  có Internet.

| Đích | TCP | Nguồn được phép |
| --- | --- | --- |
| EC2 chính | `80` | IP public của bạn với CIDR `/32` khi thử HTTP |
| EC2 chính | `5432`, `5672`, `9000`, `6333`, `9200` | Security Group của worker |
| Worker phục vụ tìm kiếm | `8000` | Security Group của EC2 chính |

Trong phase 1, truy cập `http://<IP-public-máy-chính>` bằng tài khoản và dữ
liệu thử nghiệm. Khi cho người khác đăng nhập, đặt HTTPS ở reverse proxy trên
máy chính. Khi dùng proxy đó, đặt `EC2_WEB_BIND_IP=127.0.0.1`,
`EC2_WEB_PORT=8088` và `PUBLIC_ORIGIN=https://<địa-chỉ-trình-duyệt>`. Proxy TLS
cần chuyển tiếp tới `127.0.0.1:8088`, giữ nguyên header `Host`, đường dẫn và
query string, đồng thời cho phép upload theo giới hạn 512 MiB của ứng dụng.

## Biến môi trường

Mỗi máy có file `.env` riêng ở thư mục gốc của bản clone. Dùng
`.env.ec2.example` làm mẫu cho máy chính và `.env.worker.example` cho mỗi
worker. Docker Compose tự đọc `.env` hoặc nhận biến từ shell. Biến đã đặt
trong shell được ưu tiên hơn giá trị trong file.

Khi cần chọn file khác trên cùng một máy, thêm `--env-file` vào lệnh Compose,
ví dụ `docker compose --env-file .env.staging -f docker-compose-worker.yml config --quiet`.
File được chọn cần chứa đầy đủ biến cho vai trò đang chạy.

## 1. Khởi động EC2 chính

```bash
cp .env.ec2.example .env
chmod 600 .env
```

Điền IP thực tế và các secret còn trống. Dùng mật khẩu riêng cho PostgreSQL,
RabbitMQ và MinIO. Đặt user RabbitMQ khác `guest`. Có thể dùng
`openssl rand -hex 32` để tạo giá trị ngẫu nhiên cho từng secret. Compose yêu
cầu `SEARCH_AI_BASE_URL` trỏ đến địa chỉ private của worker đã chọn. Backend
có thể khởi động và tạo schema trước khi worker đó sẵn sàng.

```bash
docker compose -f docker-compose.yml -f docker-compose.ec2.yml config --quiet
docker compose -f docker-compose.yml -f docker-compose.ec2.yml up -d --build --wait --wait-timeout 300
```

Nginx nhận frontend, `/api/` và URL ảnh trên cùng địa chỉ `PUBLIC_ORIGIN`.
Nếu IP public đổi, cập nhật `PUBLIC_ORIGIN` rồi chạy lại lệnh `up` trên máy chính.
URL ảnh được ký cho hai bucket `media-originals` và `media-thumbnails`.
Với dữ liệu từ cấu hình local mặc định, khi chuyển PostgreSQL sang EC2 hãy
chép các object từ `images` và `thumbnails` vào hai bucket EC2 tương ứng và
giữ nguyên object key. Khôi phục Qdrant và Elasticsearch nếu cần giữ các chỉ
mục hiện có. Nếu đổi checkpoint embedding, dùng collection mới và index lại
để toàn bộ vector được tạo bởi cùng một model.

## 2. Khởi động từng worker

```bash
cp .env.worker.example .env
chmod 600 .env
```

Điền `MAIN_PRIVATE_IP` của máy chính, `WORKER_PRIVATE_IP` của worker hiện
tại và các giá trị dùng chung trong `.env` trên máy chính. Dùng cùng `SIGLIP_MODEL` và
`SIGLIP_MODEL_REVISION` trên mọi worker. Nếu đường dẫn ảnh cũ trỏ đến một kho
khác, thêm đúng hostname của kho đó vào `INDEXING_ALLOWED_IMAGE_HOSTS` cùng
IP MinIO nội bộ.

```bash
docker compose -f docker-compose-worker.yml config --quiet
docker compose -f docker-compose-worker.yml up -d --build --wait --wait-timeout 900
```

Lặp lại trên máy mới để thêm worker. RabbitMQ chia việc từ cùng một queue.
Các worker mới lập tức tăng số consumer, còn tìm kiếm qua backend tiếp tục
dùng `SEARCH_AI_BASE_URL`. Khi dừng worker đang phục vụ tìm kiếm, đổi URL này
sang một worker khỏe rồi chạy lại lệnh `up` của máy chính để áp dụng.

## 3. Kiểm tra luồng trong trình duyệt

1. Mở `PUBLIC_ORIGIN`, đăng nhập, upload ảnh có chữ và một GIF hoặc MP4.
2. Kiểm tra batch hoàn thành, ảnh gốc và thumbnail hiển thị, video phát được.
3. Thử tìm bằng ảnh, mô tả và từ khóa OCR. Kiểm tra lại trang chi tiết ảnh
   sau khi tải lại URL trực tiếp.
4. Khi thêm worker, upload đủ ảnh để tạo nhiều message và xem log
   `indexing-service` trên cả hai máy. So sánh thời gian xử lý với lần chạy
   một worker và kiểm tra khả năng nhận lại job khi dừng một worker.
