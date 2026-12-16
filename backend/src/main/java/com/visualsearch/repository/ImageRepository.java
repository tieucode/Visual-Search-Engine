package com.visualsearch.repository;

import com.visualsearch.entity.Image;
import com.visualsearch.enums.ImageType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.UUID;
import java.util.List;
import java.time.Instant;

@Repository
public interface ImageRepository extends JpaRepository<Image, UUID> {

    @Query("select i from Image i where i.uploadedBy.id = :userId and i.type = :type " +
            "and i.createdAt >= :fromDate and i.createdAt < :toDate " +
            "and (i.createdAt < :beforeDate or (i.createdAt = :beforeDate and i.id < :beforeId)) " +
            "order by i.createdAt desc, i.id desc")
    List<Image> findUserUploadsAfter(@Param("userId") UUID userId, @Param("type") ImageType type,
            @Param("fromDate") Instant fromDate, @Param("toDate") Instant toDate,
            @Param("beforeDate") Instant beforeDate, @Param("beforeId") UUID beforeId,
            org.springframework.data.domain.Pageable pageable);

    @Query("select i from Image i where i.uploadedBy.id = :userId and i.type = :type " +
            "and i.createdAt >= :fromDate and i.createdAt < :toDate " +
            "order by i.createdAt desc, i.id desc")
    List<Image> findFirstUserUploads(@Param("userId") UUID userId, @Param("type") ImageType type,
            @Param("fromDate") Instant fromDate, @Param("toDate") Instant toDate,
            org.springframework.data.domain.Pageable pageable);

    List<Image> findByIdInAndType(List<UUID> ids, ImageType type);

    @Query("""
            select i from Image i
            where i.id in :ids and i.type = com.visualsearch.enums.ImageType.UPLOAD
              and (i.mediaKind = com.visualsearch.enums.MediaKind.IMAGE or exists (
                  select ix.id from ImageIndex ix
                  where ix.image.id = i.id and ix.status = com.visualsearch.enums.IndexStatus.SUCCESS
              ))
            """)
    List<Image> findSearchableMedia(List<UUID> ids);
}
