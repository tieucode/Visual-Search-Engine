package com.visualsearch.dto.history;

import java.util.List;

public record ImageUploadHistoryPageData(List<ImageUploadHistoryResponse> items, int size,
                                         boolean hasMore, String nextCursor) {}
