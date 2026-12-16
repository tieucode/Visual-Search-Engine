import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Play } from 'lucide-react';
import { SearchImage } from '../search/SearchImage';
import type { SearchImageData } from '../../types/search';
import { formatClipDuration } from '../../utils/format';

export interface LibraryTile {
  image: SearchImageData;
  day: string;
  dayLabel: string;
}

interface DaySegment {
  day: string;
  label: string;
  startsDay: boolean;
  tiles: LibraryTile[];
}

const COLUMN_GAP = 12;
const MIN_TILE_WIDTH = 180;

function packRows(tiles: LibraryTile[], columns: number) {
  const rows: DaySegment[][] = [];
  for (let offset = 0; offset < tiles.length; offset += columns) {
    const row: DaySegment[] = [];
    for (let i = offset; i < Math.min(offset + columns, tiles.length); i++) {
      const tile = tiles[i];
      const previous = row[row.length - 1];
      if (previous?.day === tile.day) {
        previous.tiles.push(tile);
      } else {
        row.push({
          day: tile.day,
          label: tile.dayLabel,
          startsDay: i === 0 || tiles[i - 1].day !== tile.day,
          tiles: [tile],
        });
      }
    }
    rows.push(row);
  }
  return rows;
}

export function LibraryGrid({ tiles, onOpen }: { tiles: LibraryTile[]; onOpen: (id: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [columns, setColumns] = useState(2);

  useLayoutEffect(() => {
    const grid = ref.current;
    if (!grid) return;
    const measure = () => {
      const count = Math.floor((grid.clientWidth + COLUMN_GAP) / (MIN_TILE_WIDTH + COLUMN_GAP));
      setColumns(Math.max(2, Math.min(6, count)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(grid);
    return () => observer.disconnect();
  }, []);

  const rows = useMemo(() => packRows(tiles, columns), [tiles, columns]);

  return (
    <div ref={ref} className="library-grid">
      {rows.map(row => {
        const hasHeading = row.some(segment => segment.startsDay);
        return (
          <div
            key={row[0].tiles[0].image.imageId}
            className="library-grid__row"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, columnGap: COLUMN_GAP }}
          >
            {row.map(segment => (
              <div
                key={segment.day}
                className="library-grid__segment"
                style={{ gridColumn: `span ${segment.tiles.length}` }}
              >
                {hasHeading && (segment.startsDay ? (
                  <h2 className="library-grid__day">
                    <time dateTime={segment.day}>{segment.label}</time>
                  </h2>
                ) : <div className="library-grid__day library-grid__day--continuation" aria-hidden="true" />)}
                <div
                  className="library-grid__tiles"
                  style={{
                    gridTemplateColumns: `repeat(${segment.tiles.length}, minmax(0, 1fr))`,
                    columnGap: COLUMN_GAP,
                  }}
                >
                  {segment.tiles.map(({ image }, index) => {
                    const clip = image.mediaKind === 'GIF' || image.mediaKind === 'VIDEO';
                    const ratio = image.width && image.height ? image.width / image.height : null;
                    const square = !clip && ratio !== null && ratio >= 0.95 && ratio <= 1.05;
                    return (
                      <button
                        key={image.imageId}
                        type="button"
                        className="library-grid__tile"
                        data-square={square || undefined}
                        aria-label={`Xem ${clip ? 'clip' : 'ảnh'} ${index + 1} · ${segment.label}`}
                        onClick={() => onOpen(image.imageId)}
                      >
                        <SearchImage image={image} alt="" />
                        {clip && (
                          <span className="library-grid__clip" aria-hidden="true">
                            <Play size={12} />
                            {image.durationMs ? formatClipDuration(image.durationMs) : null}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
