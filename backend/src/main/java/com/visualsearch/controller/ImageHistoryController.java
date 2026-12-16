
package com.visualsearch.controller;

import com.visualsearch.dto.BaseResponse;
import com.visualsearch.dto.history.ImageUploadHistoryPageData;
import com.visualsearch.entity.User;
import com.visualsearch.service.ImageHistoryService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDate;

@RestController
@RequestMapping("/api/images")
@RequiredArgsConstructor
public class ImageHistoryController {

    private final ImageHistoryService imageHistoryService;

    @GetMapping("/my-uploads")
    public BaseResponse<ImageUploadHistoryPageData> getMyUploads(
            @RequestParam(defaultValue = "24") int size,
            @RequestParam(required = false) String cursor,
            @RequestParam(required = false) LocalDate fromDate,
            @RequestParam(required = false) LocalDate toDate,
            @AuthenticationPrincipal User currentUser
    ) {
        ImageUploadHistoryPageData result = imageHistoryService.getMyUploads(
                currentUser.getId(), size, cursor, fromDate, toDate);

        return BaseResponse.of(
                HttpStatus.OK.value(),
                "Lấy lịch sử upload thành công",
                result
        );
    }
}
