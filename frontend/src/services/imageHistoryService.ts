
import { getAccessToken } from "./authToken";
import type { MediaKind } from "../types/search";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8080/api";

export interface UploadHistoryItem {
  id: string;
  imageUrl: string;
  thumbnailUrl: string | null;
  width: number | null;
  height: number | null;
  fileSize: number | null;
  fileFormat: string;
  mediaKind?: MediaKind;
  durationMs?: number | null;
  type: string;
  createdAt: string;
}

export interface CursorPage<T> {
  items: T[];
  size: number;
  hasMore: boolean;
  nextCursor: string | null;
}

interface ApiResponse<T> {
  status: number;
  message: string;
  timestamp: string;
  data: T;
}

export async function getMyUploads(
  size = 24,
  cursor?: string | null,
  fromDate?: string,
  toDate?: string,
  signal?: AbortSignal
): Promise<CursorPage<UploadHistoryItem>> {
  const token = getAccessToken();

  if (!token) {
    throw new Error("Vui lòng đăng nhập để xem lịch sử upload.");
  }

  const params = new URLSearchParams({ size: String(size) });
  if (cursor) params.set('cursor', cursor);
  if (fromDate) params.set('fromDate', fromDate);
  if (toDate) params.set('toDate', toDate);
  const response = await fetch(
    `${API_BASE_URL}/images/my-uploads?${params}`,
    {
      method: "GET",
      signal,
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error("Phiên đăng nhập không hợp lệ hoặc đã hết hạn.");
    }

    throw new Error(
      `Không thể tải lịch sử upload (${response.status}).`
    );
  }

  const body: ApiResponse<CursorPage<UploadHistoryItem>> =
    await response.json();

  return body.data;
}
