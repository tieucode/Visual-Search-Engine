import { request } from './apiClient';
import type { MediaKind } from '../types/search';

export interface UploadHistoryItem {
  id: string;
  imageUrl: string;
  thumbnailUrl: string | null;
  width: number | null;
  height: number | null;
  fileSize: number | null;
  fileFormat: string | null;
  mediaKind?: MediaKind;
  durationMs?: number | null;
  type: string | null;
  createdAt: string;
}

export interface CursorPage<T> {
  items: T[];
  size: number;
  hasMore: boolean;
  nextCursor: string | null;
}

export async function getMyUploads(
  size: number,
  cursor: string | null,
  fromDate: string,
  toDate: string,
  signal: AbortSignal,
): Promise<CursorPage<UploadHistoryItem>> {
  const response = await request<CursorPage<UploadHistoryItem>>({
    method: 'GET',
    url: '/images/my-uploads',
    params: {
      size,
      cursor: cursor ?? undefined,
      fromDate: fromDate || undefined,
      toDate: toDate || undefined,
    },
    signal,
  });
  return response.data;
}
