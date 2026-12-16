import { useEffect, useRef } from 'react';

export function useInfiniteScroll(enabled: boolean, loadMore: () => void, page: unknown) {
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = sentinel.current;
    if (!enabled || !node || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) loadMore();
    }, { rootMargin: '0px 0px 650px 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [enabled, loadMore, page]);

  return sentinel;
}
