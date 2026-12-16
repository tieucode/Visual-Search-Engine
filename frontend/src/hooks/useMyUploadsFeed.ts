import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiClientError } from '../services/apiClient';
import { getMyUploads, type CursorPage, type UploadHistoryItem } from '../services/imageHistoryService';

const PAGE_SIZE = 24;

export function useMyUploadsFeed(fromDate: string, toDate: string) {
  const [items, setItems] = useState<UploadHistoryItem[]>([]);
  const [page, setPage] = useState<CursorPage<UploadHistoryItem> | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [unauthorized, setUnauthorized] = useState(false);
  const requestRef = useRef<AbortController | null>(null);
  const pageRef = useRef<CursorPage<UploadHistoryItem> | null>(null);

  const load = useCallback(async (cursor: string | null) => {
    if (requestRef.current) return;
    const request = new AbortController();
    requestRef.current = request;
    if (cursor) {
      setLoadingMore(true);
      setMoreError(null);
    } else {
      setLoading(true);
      setError(null);
      setUnauthorized(false);
    }

    try {
      const result = await getMyUploads(PAGE_SIZE, cursor, fromDate, toDate, request.signal);
      if (request.signal.aborted) return;
      if (result.hasMore && (!result.nextCursor || result.nextCursor === cursor)) {
        throw new Error('Không thể tải trang tiếp theo. Vui lòng thử lại.');
      }

      pageRef.current = result;
      setPage(result);
      setItems(previous => {
        const combined = cursor ? [...previous, ...result.items] : result.items;
        return Array.from(new Map(combined.map(item => [item.id, item])).values());
      });
    } catch (failure) {
      if (request.signal.aborted) return;
      if (failure instanceof ApiClientError && failure.status === 401) {
        setUnauthorized(true);
        pageRef.current = null;
      }
      const fallback = cursor ? 'Không thể tải thêm ảnh.' : 'Không thể tải kho ảnh.';
      const message = failure instanceof Error ? failure.message : fallback;
      if (cursor) setMoreError(message);
      else setError(message);
    } finally {
      if (requestRef.current === request) {
        requestRef.current = null;
        if (cursor) setLoadingMore(false);
        else setLoading(false);
      }
    }
  }, [fromDate, toDate]);

  const retry = useCallback(() => { void load(null); }, [load]);
  const loadMore = useCallback(() => {
    const previous = pageRef.current;
    if (previous?.hasMore && previous.nextCursor) void load(previous.nextCursor);
  }, [load]);

  useEffect(() => {
    retry();
    return () => {
      requestRef.current?.abort();
      requestRef.current = null;
      pageRef.current = null;
    };
  }, [retry]);

  return { items, page, loading, loadingMore, error, moreError, unauthorized, retry, loadMore };
}
