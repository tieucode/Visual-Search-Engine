import type { ReactNode } from 'react';
import { AlertCircle, Check, Loader2, SearchX } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../common';
import { useInfiniteScroll } from '../../hooks/useInfiniteScroll';

export function FeedSkeleton({ label = 'Đang tìm ảnh' }: { label?: string }) {
  return <div className="search-skeleton" role="status" aria-label={label}>
    {Array.from({ length: 12 }, (_, index) => <div className="skeleton" key={index} />)}
    <span className="sr-only">{label}…</span>
  </div>;
}

interface FeedStatusProps {
  feed: {
    page: { hasMore: boolean } | null;
    items: readonly unknown[];
    loading: boolean;
    loadingMore: boolean;
    error: string | null;
    moreError: string | null;
    unauthorized: boolean;
    loadMore: () => void;
  };
  retry: () => void;
  empty?: string;
  emptyAction?: ReactNode;
  loadingLabel?: string;
  endLabel?: string;
}

export function FeedStatus({
  feed, retry, empty = 'Không tìm thấy ảnh phù hợp.', emptyAction, loadingLabel, endLabel,
}: FeedStatusProps) {
  const { page, loading, loadingMore, error, moreError, unauthorized, loadMore } = feed;
  const canLoadMore = Boolean(page?.hasMore && !loading && !loadingMore && !error && !moreError && !unauthorized);
  const sentinel = useInfiniteScroll(canLoadMore, loadMore, page);

  if (loading) return <FeedSkeleton label={loadingLabel} />;
  if (unauthorized) return <div className="search-status" role="alert">
    <AlertCircle size={24} aria-hidden="true" />
    <p>Phiên đăng nhập đã hết hạn.</p>
    <Link className="button button--primary" to="/login">Đăng nhập lại</Link>
  </div>;
  if (error) return <div className="search-status" role="alert">
    <AlertCircle size={24} aria-hidden="true" />
    <p>{error}</p>
    <Button variant="outline" onClick={retry}>Thử lại</Button>
  </div>;
  if (!page) return null;
  if (!feed.items.length && !page.hasMore) return <div className="search-status">
    <SearchX size={28} aria-hidden="true" />
    <p role="status">{empty}</p>
    {emptyAction}
  </div>;
  return <div ref={sentinel} className="search-feed-end" data-state={page.hasMore ? 'more' : 'end'}>
    {moreError ? <div role="alert"><p>{moreError}</p><Button variant="outline" onClick={loadMore}>Thử tải thêm</Button></div>
      : loadingMore ? <p role="status"><Loader2 className="search-spinner" size={18} aria-hidden="true" /><span className="sr-only">Đang tải thêm ảnh…</span></p>
      : page.hasMore ? <Button variant="ghost" onClick={loadMore}>Tải thêm ảnh</Button>
      : <p role="status"><Check size={16} aria-hidden="true" /><span className={endLabel ? undefined : 'sr-only'}>{endLabel ?? 'Bạn đã xem hết kết quả'}</span></p>}
  </div>;
}
