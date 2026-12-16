import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/common';
import { ImageViewer } from '../components/common/ImageViewer';
import { FeedStatus } from '../components/search/FeedStatus';
import { MasonryGrid } from '../components/search/MasonryGrid';
import { useMyUploadsFeed } from '../hooks/useMyUploadsFeed';
import type { UploadHistoryItem } from '../services/imageHistoryService';
import type { MediaKind, SearchImageData } from '../types/search';
import '../styles/search.css';
import '../styles/my-images.css';

const LIBRARY_ZONE = 'Asia/Ho_Chi_Minh';
const DAY_MS = 24 * 60 * 60 * 1000;
const DAY_KEY = new Intl.DateTimeFormat('en-CA', {
  timeZone: LIBRARY_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
});
const DAY_LABEL = new Intl.DateTimeFormat('vi-VN', {
  timeZone: LIBRARY_ZONE, day: 'numeric', month: 'long', year: 'numeric',
});

interface DateRange {
  fromDate: string;
  toDate: string;
}

const EMPTY_RANGE: DateRange = { fromDate: '', toDate: '' };

function getDayKey(date: Date) {
  const parts = Object.fromEntries(DAY_KEY.formatToParts(date).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function getMediaKind(item: UploadHistoryItem): MediaKind {
  if (item.fileFormat === 'MP4') return 'VIDEO';
  if (item.fileFormat === 'GIF') return 'GIF';
  return item.mediaKind ?? 'IMAGE';
}

export function MyImagesPage() {
  const [draft, setDraft] = useState(EMPTY_RANGE);
  const [applied, setApplied] = useState(EMPTY_RANGE);
  const filtering = Boolean(applied.fromDate || applied.toDate);
  const hasDraft = Boolean(draft.fromDate || draft.toDate);

  function applyDates(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.fromDate && draft.toDate && draft.fromDate > draft.toDate) return;
    setApplied(draft);
    window.scrollTo(0, 0);
  }

  function clearDates() {
    setDraft(EMPTY_RANGE);
    setApplied(EMPTY_RANGE);
    window.scrollTo(0, 0);
  }

  return <main className="my-images-page page-container page-container--grid">
    <header className="my-images-heading">
      <h1>Kho ảnh của tôi</h1>
      <form className="my-images-filter" aria-label="Lọc theo ngày tải lên" onSubmit={applyDates}>
        <label>
          <span>Từ ngày</span>
          <input type="date" value={draft.fromDate} max={draft.toDate || undefined}
            onChange={event => setDraft({ ...draft, fromDate: event.target.value })} />
        </label>
        <label>
          <span>Đến ngày</span>
          <input type="date" value={draft.toDate} min={draft.fromDate || undefined}
            onChange={event => setDraft({ ...draft, toDate: event.target.value })} />
        </label>
        <Button type="submit" variant="outline">Lọc</Button>
        {(filtering || hasDraft) && <Button variant="ghost" onClick={clearDates}>Xóa lọc</Button>}
      </form>
    </header>
    <MyImageResults key={`${applied.fromDate}:${applied.toDate}`}
      range={applied} filtering={filtering} onClear={clearDates} />
  </main>;
}

function MyImageResults({ range, filtering, onClear }: {
  range: DateRange;
  filtering: boolean;
  onClear: () => void;
}) {
  const feed = useMyUploadsFeed(range.fromDate, range.toDate);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const index = feed.items.findIndex(item => item.id === selectedId);
  const selected = feed.items[index];
  const isVideo = selected ? getMediaKind(selected) === 'VIDEO' : false;

  const groups = useMemo(() => {
    const byDate = new Map<string, { date: Date; tiles: SearchImageData[] }>();
    for (const item of feed.items) {
      const date = new Date(item.createdAt);
      const key = getDayKey(date);
      const group = byDate.get(key) ?? { date, tiles: [] };
      group.tiles.push({
        imageId: item.id,
        imageUrl: item.imageUrl,
        thumbnailUrl: item.thumbnailUrl || item.imageUrl,
        width: item.width,
        height: item.height,
        score: 0,
        mediaKind: getMediaKind(item),
        durationMs: item.durationMs,
      });
      byDate.set(key, group);
    }
    return byDate;
  }, [feed.items]);

  const now = Date.now();
  const today = getDayKey(new Date(now));
  const yesterday = getDayKey(new Date(now - DAY_MS));
  const total = feed.items.length;

  function move(step: number) {
    const item = feed.items[(index + step + total) % total];
    if (item) setSelectedId(item.id);
  }

  return <section className="my-images-days" aria-label="Ảnh và clip đã tải lên" aria-busy={feed.loading || feed.loadingMore}>
    {Array.from(groups, ([key, group]) => (
      <section className="my-images-day" key={key} aria-labelledby={`uploads-${key}`}>
        <h2 id={`uploads-${key}`}>
          {key === today ? 'Hôm nay' : key === yesterday ? 'Hôm qua' : DAY_LABEL.format(group.date)}
        </h2>
        <MasonryGrid items={group.tiles} onImageClick={item => setSelectedId(item.imageId)} />
      </section>
    ))}
    <FeedStatus
      feed={feed}
      retry={feed.retry}
      empty={filtering ? 'Không có ảnh hoặc clip trong khoảng ngày này.' : 'Bạn chưa tải ảnh hoặc clip nào.'}
      emptyAction={filtering
        ? <Button variant="outline" onClick={onClear}>Xóa lọc</Button>
        : <Link className="button button--primary" to="/upload">Tải ảnh lên</Link>}
      loadingLabel="Đang tải kho ảnh"
      endLabel="Bạn đã xem hết kho ảnh."
    />
    {selected && <ImageViewer
      src={selected.imageUrl}
      alt={isVideo ? 'Clip trong kho của tôi' : 'Ảnh trong kho của tôi'}
      video={isVideo}
      onClose={() => setSelectedId(null)}
      onPrevious={total > 1 ? () => move(-1) : undefined}
      onNext={total > 1 ? () => move(1) : undefined}
      count={total > 1 ? `${index + 1} / ${total}` : undefined}
    />}
  </section>;
}
