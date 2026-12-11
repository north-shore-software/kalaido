import {
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

export interface UseAutoScrollOptions {
  active: boolean;
  content: unknown;
  /** Distance from the bottom (px) within which the view stays pinned to the end. */
  threshold?: number;
  /**
   * Distance from the bottom (px) beyond which the end counts as far away, so
   * `showScrollToEnd` turns on even before anything new arrives below.
   * Defaults to `threshold`.
   */
  awayThreshold?: number;
}

export interface UseAutoScrollResult<T extends HTMLElement> {
  containerRef: RefObject<T | null>;
  onScroll: () => void;
  /**
   * True when the user has scrolled away from the end: either far enough to
   * count as scrolled up a bunch, or anywhere beyond `threshold` while new
   * content has arrived below the fold.
   */
  showScrollToEnd: boolean;
  scrollToEnd: () => void;
}

function distanceFromBottom(el: HTMLElement): number {
  return el.scrollHeight - el.scrollTop - el.clientHeight;
}

export function useAutoScroll<T extends HTMLElement = HTMLDivElement>({
  active,
  content,
  threshold = 40,
  awayThreshold,
}: UseAutoScrollOptions): UseAutoScrollResult<T> {
  const farThreshold = awayThreshold ?? threshold;
  const containerRef = useRef<T | null>(null);
  const userScrolledUp = useRef(false);
  const unseenWhileAway = useRef(false);
  const jumpingToEnd = useRef(false);
  const lastJumpScrollTop = useRef(0);
  const wasActive = useRef(false);
  const [prevActive, setPrevActive] = useState(active);
  const [showScrollToEnd, setShowScrollToEnd] = useState(false);

  if (active !== prevActive) {
    setPrevActive(active);
    if (active) {
      setShowScrollToEnd(false);
    }
  }

  const syncShowScrollToEnd = useCallback(
    (el: HTMLElement) => {
      const distance = distanceFromBottom(el);
      setShowScrollToEnd(
        distance > farThreshold ||
          (unseenWhileAway.current && distance > threshold),
      );
    },
    [farThreshold, threshold],
  );

  const onScroll = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const distance = distanceFromBottom(el);
    if (jumpingToEnd.current) {
      if (distance <= threshold) {
        jumpingToEnd.current = false;
        return;
      }
      if (el.scrollTop >= lastJumpScrollTop.current) {
        lastJumpScrollTop.current = el.scrollTop;
        return;
      }
      // The user scrolled upward mid-jump; hand control back immediately.
      jumpingToEnd.current = false;
    }
    userScrolledUp.current = distance > threshold;
    if (!userScrolledUp.current) {
      unseenWhileAway.current = false;
    }
    syncShowScrollToEnd(el);
  }, [syncShowScrollToEnd, threshold]);

  const scrollToEnd = useCallback(() => {
    userScrolledUp.current = false;
    unseenWhileAway.current = false;
    setShowScrollToEnd(false);
    const el = containerRef.current;
    if (!el) return;
    if (
      typeof el.scrollTo === "function" &&
      distanceFromBottom(el) > threshold
    ) {
      jumpingToEnd.current = true;
      lastJumpScrollTop.current = el.scrollTop;
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    } else {
      jumpingToEnd.current = false;
      el.scrollTop = el.scrollHeight;
    }
  }, [threshold]);

  useEffect(() => {
    if (active && !wasActive.current) {
      userScrolledUp.current = false;
      unseenWhileAway.current = false;
      jumpingToEnd.current = false;
    }
    wasActive.current = active;
  }, [active]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: content is the re-run trigger — every change scrolls to the bottom unless the user scrolled up
  useEffect(() => {
    if (!active) return;
    const el = containerRef.current;
    if (!el) return;
    if (userScrolledUp.current) {
      unseenWhileAway.current = true;
      syncShowScrollToEnd(el);
      return;
    }
    el.scrollTop = el.scrollHeight;
  }, [active, content, syncShowScrollToEnd]);

  return { containerRef, onScroll, showScrollToEnd, scrollToEnd };
}
