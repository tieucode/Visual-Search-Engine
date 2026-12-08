import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CalendarDays, Check, Filter, Images, Loader2, SearchX } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../components/common';
import { ImageViewer } from '../components/common/ImageViewer';
import { MasonryGrid } from '../components/search/MasonryGrid';
import { getMyUploads, type UploadHistoryItem } from '../services/imageHistoryService';
import type { SearchImageData } from '../types/search';
import '../styles/search.css';
import '../styles/my-images.css';

const PAGE_SIZE = 24;
const HO_CHI_MINH_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
});
const HO_CHI_MINH_LABEL = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
});

function getDayKey(timestamp: string) {
  const parts = Object.fromEntries(HO_CHI_MINH_DAY.formatToParts(new Date(timestamp)).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function formatDay(day: string) {
  return HO_CHI_MINH_LABEL.format(new Date(`${day}T12:00:00Z`));
}

export function MyImagesPage() {
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [appliedDates, setAppliedDates] = useState({ fromDate: '', toDate: '' });
  const [items, setItems] = useState<UploadHistoryItem[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [unauthorized, setUnauthorized] = useState(false);
  const [reload, setReload] = useState(0);
  const [selectedImage, setSelectedImage] = useState<UploadHistoryItem | null>(null);
  const nextCursor = useRef<string | null>(null);
  const busy = useRef(false);
  const sentinel = useRef<HTMLDivElement>(null);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    busy.current = true;
    nextCursor.current = null;
    setItems([]); setHasMore(false); setLoading(true); setLoadingMore(false);
    setError(null); setMoreError(null); setUnauthorized(false);
    getMyUploads(PAGE_SIZE, null, appliedDates.fromDate, appliedDates.toDate, request.signal)
      .then(result => {
        setItems(result.items);
        nextCursor.current = result.nextCursor;
        setHasMore(result.hasMore);
      })
      .catch(failure => {
        if (request.signal.aborted) return;
        setUnauthorized(failure instanceof Error && /đăng nhập|phiên đăng nhập/i.test(failure.message));
        setError(failure instanceof Error ? failure.message : 'Không thể tải kho ảnh. Vui lòng thử lại.');
      })
      .finally(() => {
        if (!request.signal.aborted) { busy.current = false; setLoading(false); }
      });
    return () => request.abort();
  }, [appliedDates, reload]);

  const loadMore = useCallback(async () => {
    if (busy.current || !hasMore || !nextCursor.current) return;
    busy.current = true;
    const request = new AbortController();
    controller.current = request;
    setLoadingMore(true); setMoreError(null);
    try {
      const result = await getMyUploads(PAGE_SIZE, nextCursor.current, appliedDates.fromDate, appliedDates.toDate, request.signal);
      if (request.signal.aborted) return;
      setItems(existing => [...existing, ...result.items]);
      nextCursor.current = result.nextCursor;
      setHasMore(result.hasMore);
    } catch (failure) {
      if (!request.signal.aborted) setMoreError(failure instanceof Error ? failure.message : 'Không thể tải thêm ảnh.');
    } finally {
      if (!request.signal.aborted) { busy.current = false; setLoadingMore(false); }
    }
  }, [appliedDates, hasMore]);

  useEffect(() => {
    const node = sentinel.current;
    if (!node || !hasMore || loading || loadingMore || error || moreError) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) void loadMore();
    }, { rootMargin: '0px 0px 650px 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, error, moreError, loadMore, items.length]);

  const gridItems = useMemo<SearchImageData[]>(() => items.map(image => ({
    imageId: image.id, imageUrl: image.imageUrl, thumbnailUrl: image.thumbnailUrl || image.imageUrl,
    width: image.width, height: image.height, score: 0,
  })), [items]);
  const groupedItems = useMemo(() => {
    const groups = new Map<string, SearchImageData[]>();
    items.forEach((image, index) => {
      const day = getDayKey(image.createdAt);
      const group = groups.get(day) ?? [];
      group.push(gridItems[index]);
      groups.set(day, group);
    });
    return [...groups.entries()];
  }, [items, gridItems]);

  const applyDates = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (fromDate && toDate && fromDate > toDate) return;
    setAppliedDates({ fromDate, toDate });
  };

  return <main className="my-images-page page-container page-container--grid">
    <header className="my-images-heading">
      <div><span className="my-images-heading__icon"><Images size={22} aria-hidden="true" /></span>
        <div><h1>Kho ảnh của tôi</h1><p>Các ảnh bạn đã tải lên, mới nhất được hiển thị trước.</p></div>
      </div>
      <form className="my-images-filter" onSubmit={applyDates}>
        <label><span className="my-images-filter__label"><CalendarDays size={14} aria-hidden="true" />Từ ngày</span><input type="date" value={fromDate} max={toDate || undefined} onChange={event => setFromDate(event.target.value)} /></label>
        <label><span className="my-images-filter__label"><CalendarDays size={14} aria-hidden="true" />Đến ngày</span><input type="date" value={toDate} min={fromDate || undefined} onChange={event => setToDate(event.target.value)} /></label>
        <Button type="submit" variant="outline" className="my-images-filter__submit"><Filter size={16} aria-hidden="true" />Lọc</Button>
        {(appliedDates.fromDate || appliedDates.toDate) && <Button type="button" variant="ghost" onClick={() => { setFromDate(''); setToDate(''); setAppliedDates({ fromDate: '', toDate: '' }); }}>Xóa lọc</Button>}
      </form>
    </header>
    <section className="my-images-results" aria-label="Ảnh đã tải lên" aria-busy={loading || loadingMore}>
      {loading ? <MasonryGrid items={[]} loading /> : <div className="my-images-days">
        {groupedItems.map(([day, dayItems]) => <section className="my-images-day" key={day} aria-label={`Ảnh ngày ${formatDay(day)}`}>
          <header className="my-images-day__heading"><h2>{formatDay(day)}</h2><span>{dayItems.length} ảnh</span></header>
          <MasonryGrid items={dayItems} onImageClick={image => setSelectedImage(items.find(item => item.id === image.imageId) ?? null)} />
        </section>)}
      </div>}
      {loading ? null : unauthorized ? <div className="search-status" role="alert"><AlertCircle size={24} /><p>Phiên đăng nhập đã hết hạn.</p><Link className="button button--primary" to="/login">Đăng nhập lại</Link></div>
        : error ? <div className="search-status" role="alert"><AlertCircle size={24} /><p>{error}</p><Button variant="outline" onClick={() => setReload(value => value + 1)}>Thử lại</Button></div>
        : items.length === 0 ? <div className="search-status" role="status"><SearchX size={28} /><p>Chưa có ảnh nào trong khoảng thời gian này.</p></div>
        : <div ref={sentinel} className="search-feed-end" data-state={hasMore ? 'more' : 'end'}>
          {moreError ? <div role="alert"><p>{moreError}</p><Button variant="outline" onClick={() => void loadMore()}>Thử tải thêm</Button></div>
            : loadingMore ? <p role="status"><Loader2 className="search-spinner" size={18} /><span className="sr-only">Đang tải thêm ảnh…</span></p>
            : hasMore ? <span className="sr-only">Cuộn xuống để tải thêm ảnh</span>
            : <p role="status"><Check size={16} /><span className="sr-only">Bạn đã xem hết ảnh</span></p>}
        </div>}
    </section>
    {selectedImage && <ImageViewer src={selectedImage.imageUrl} alt="Ảnh trong kho của tôi" onClose={() => setSelectedImage(null)} />}
  </main>;
}
