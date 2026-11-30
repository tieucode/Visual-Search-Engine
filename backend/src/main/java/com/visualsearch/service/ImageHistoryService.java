package com.visualsearch.service;

import com.visualsearch.dto.history.ImageUploadHistoryResponse;
import com.visualsearch.entity.Image;
import com.visualsearch.repository.ImageRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import com.visualsearch.dto.history.ImageUploadHistoryPageData;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import com.visualsearch.enums.ImageType;

@Service
@RequiredArgsConstructor
public class ImageHistoryService {

    private static final ZoneId APP_TIME_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final ImageRepository imageRepository;
    private final ImageUrlResolver urls;
    private final ImageHistoryCursorService cursors;

    @Transactional(readOnly = true)
    public ImageUploadHistoryPageData getMyUploads(UUID userId, int size, String cursor,
                                                   LocalDate fromDate, LocalDate toDate) {
        if (size < 1 || size > 100) throw new IllegalArgumentException("Kích thước trang phải từ 1 đến 100");
        if (fromDate != null && toDate != null && fromDate.isAfter(toDate))
            throw new IllegalArgumentException("Ngày bắt đầu phải trước hoặc bằng ngày kết thúc");
        String fromKey = fromDate == null ? "" : fromDate.toString();
        String toKey = toDate == null ? "" : toDate.toString();
        Instant from = fromDate == null ? Instant.parse("0001-01-01T00:00:00Z") : fromDate.atStartOfDay(APP_TIME_ZONE).toInstant();
        Instant to = toDate == null ? Instant.parse("9999-12-31T23:59:59Z") : toDate.plusDays(1).atStartOfDay(APP_TIME_ZONE).toInstant();
        var pageable = PageRequest.of(0, size + 1);
        var position = cursor == null || cursor.isBlank() ? null : cursors.decode(cursor, userId, fromKey, toKey);
        if (position != null && position.size() != size)
            throw new com.visualsearch.exception.BadRequestException("Upload history cursor size does not match request");
        var results = position == null
                ? imageRepository.findFirstUserUploads(userId, ImageType.UPLOAD, from, to, pageable)
                : imageRepository.findUserUploadsAfter(userId, ImageType.UPLOAD, from, to,
                        position.createdAt(), position.imageId(), pageable);
        boolean hasMore = results.size() > size;
        var visible = results.stream().limit(size).toList();
        String nextCursor = hasMore ? cursors.encode(userId,
                visible.get(visible.size() - 1).getCreatedAt(), visible.get(visible.size() - 1).getId(), size, fromKey, toKey) : null;
        return new ImageUploadHistoryPageData(visible.stream().map(this::toResponse).toList(), size, hasMore, nextCursor);
    }

    private ImageUploadHistoryResponse toResponse(Image image) {
        String imageUrl = minioStorageService.getImageUrl(
                image.getPath()
        );

        String thumbnailUrl = image.getThumbnailPath() == null
                ? null
                : minioStorageService.getImageUrl(
                        image.getThumbnailPath()
                );

        return new ImageUploadHistoryResponse(
                image.getId(),
                imageUrl,
                thumbnailUrl,
                image.getWidth(),
                image.getHeight(),
                image.getFileSize(),
                image.getFileFormat() == null
                        ? null
                        : image.getFileFormat().name(),
                image.getType() == null
                        ? null
                        : image.getType().name(),
                image.getCreatedAt(),
                image.getMediaKind(),
                image.getDurationMs()
        );
    }
}
