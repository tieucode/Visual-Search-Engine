package com.visualsearch.service;

import com.visualsearch.dto.history.ImageUploadHistoryResponse;
import com.visualsearch.dto.history.ImageUploadHistoryPageData;
import com.visualsearch.enums.ImageType;
import com.visualsearch.entity.Image;
import com.visualsearch.exception.BadRequestException;
import com.visualsearch.repository.ImageRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class ImageHistoryService {

    private static final ZoneId LIBRARY_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final ImageRepository imageRepository;
    private final ImageUrlResolver urls;
    private final ImageHistoryCursorService cursors;

    @Transactional(readOnly = true)
    public ImageUploadHistoryPageData getMyUploads(UUID userId, int size, String cursor,
            LocalDate fromDate, LocalDate toDate) {
        if (size < 1 || size > 100) {
            throw new BadRequestException("Kích thước trang phải từ 1 đến 100");
        }
        if (fromDate != null && toDate != null && fromDate.isAfter(toDate)) {
            throw new BadRequestException("Ngày bắt đầu phải trước hoặc bằng ngày kết thúc");
        }

        String fromKey = fromDate == null ? "" : fromDate.toString();
        String toKey = toDate == null ? "" : toDate.toString();
        Instant from = fromDate == null
                ? Instant.parse("0001-01-01T00:00:00Z")
                : fromDate.atStartOfDay(LIBRARY_ZONE).toInstant();
        Instant to = toDate == null
                ? Instant.parse("9999-12-31T23:59:59Z")
                : toDate.plusDays(1).atStartOfDay(LIBRARY_ZONE).toInstant();
        var pageable = PageRequest.of(0, size + 1);
        var position = cursor == null || cursor.isBlank() ? null : cursors.decode(cursor, userId, fromKey, toKey);
        if (position != null && position.size() != size) {
            throw new BadRequestException("Upload history cursor size does not match request");
        }

        var results = position == null
                ? imageRepository.findFirstUserUploads(userId, ImageType.UPLOAD, from, to, pageable)
                : imageRepository.findUserUploadsAfter(userId, ImageType.UPLOAD, from, to,
                        position.createdAt(), position.imageId(), pageable);
        boolean hasMore = results.size() > size;
        var visible = results.stream().limit(size).toList();
        String nextCursor = hasMore
                ? cursors.encode(userId, visible.get(visible.size() - 1).getCreatedAt(),
                        visible.get(visible.size() - 1).getId(), size, fromKey, toKey)
                : null;
        return new ImageUploadHistoryPageData(visible.stream().map(this::toResponse).toList(), size, hasMore, nextCursor);
    }

    private ImageUploadHistoryResponse toResponse(Image image) {
        String imageUrl = urls.imageUrl(image.getPath());
        String thumbnailUrl = urls.thumbnailUrl(image.getThumbnailPath(), imageUrl);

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
