import { useEffect, useRef } from 'react';

type DragScrollTarget = HTMLElement | string | { current: HTMLElement | null };

/**
 * Enables drag-to-scroll on horizontally-scrollable elements.
 *
 * Pass a ref OR a CSS selector string to target elements.
 * - ref: attaches to a single element
 * - selector: finds all matching elements in the DOM and attaches to each
 *
 * The target elements should have `overflow-x: auto` and, ideally,
 * `cursor: grab` CSS.  Children should have `flex-shrink: 0` so they
 * don't collapse into the container width.
 *
 * @example
 *   // Single element via ref
 *   const ref = useRef<HTMLDivElement>(null);
 *   useDragScroll(ref);
 *
 * @example
 *   // All .carousel elements on the page (handles conditionally-rendered too)
 *   useDragScroll('.carousel');
 */
export function useDragScroll(target: DragScrollTarget) {
  // Store cleanup functions so we can tear down
  const cleanups = useRef<Array<() => void>>([]);
  const observerRef = useRef<MutationObserver | null>(null);

  useEffect(() => {
    // ── helpers ──────────────────────────────────────────────

    function enable(el: HTMLElement) {
      // Already initialized
      if (el.dataset.dragScroll === 'true') return;

      const dragState = {
        isDragging: false,
        startX: 0,
        scrollLeft: 0,
        clicked: false,
        preventNextClick: false,
      };

      const onPointerDown = (e: MouseEvent | TouchEvent) => {
        // Ignore right-click / non-primary buttons
        if ('button' in e && e.button !== 0) return;

        const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;

        dragState.startX = clientX;
        dragState.scrollLeft = el.scrollLeft;
        dragState.clicked = true;
        dragState.isDragging = false;
      };

      const onPointerMove = (e: MouseEvent | TouchEvent) => {
        if (!dragState.clicked) return;

        const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
        const dx = clientX - dragState.startX;
        const threshold = 6;

        if (!dragState.isDragging && Math.abs(dx) >= threshold) {
          dragState.isDragging = true;
          dragState.preventNextClick = true;
          el.style.userSelect = 'none';
          el.style.cursor = 'grabbing';
        }

        if (dragState.isDragging) {
          el.scrollLeft = dragState.scrollLeft - dx;
        }
      };

      const onPointerUp = () => {
        if (dragState.isDragging) {
          el.style.userSelect = '';
          el.style.cursor = '';
        }
        dragState.clicked = false;
        dragState.isDragging = false;
      };

      const preventClick = (e: MouseEvent) => {
        if (dragState.preventNextClick) {
          dragState.preventNextClick = false;
          e.preventDefault();
          e.stopPropagation();
        }
      };

      // Mouse events
      el.addEventListener('mousedown', onPointerDown);
      // On touch devices, add global up listeners so drag releases work
      // even if the pointer leaves the element
      document.addEventListener('mousemove', onPointerMove);
      document.addEventListener('mouseup', onPointerUp);

      // Touch events
      el.addEventListener('touchstart', onPointerDown, { passive: false });
      el.addEventListener('touchmove', onPointerMove, { passive: false });
      el.addEventListener('touchend', onPointerUp);
      el.addEventListener('touchcancel', onPointerUp);

      // Prevent click events after drag
      el.addEventListener('click', preventClick, true);

      el.dataset.dragScroll = 'true';

      cleanups.current.push(() => {
        el.removeEventListener('mousedown', onPointerDown);
        el.removeEventListener('touchstart', onPointerDown);
        el.removeEventListener('touchmove', onPointerMove);
        el.removeEventListener('touchend', onPointerUp);
        el.removeEventListener('touchcancel', onPointerUp);
        el.removeEventListener('click', preventClick, true);
        document.removeEventListener('mousemove', onPointerMove);
        document.removeEventListener('mouseup', onPointerUp);
        delete el.dataset.dragScroll;
        el.style.userSelect = '';
        el.style.cursor = '';
      });
    }

    // ── initialise ───────────────────────────────────────────

    if (typeof target === 'string') {
      // Selector mode — find matching elements, use MutationObserver
      // for dynamically-added ones
      const selector = target;

      document.querySelectorAll<HTMLElement>(selector).forEach(enable);

      observerRef.current = new MutationObserver(() => {
        document.querySelectorAll<HTMLElement>(selector).forEach(enable);
      });
      observerRef.current.observe(document.body, {
        childList: true,
        subtree: true,
      });
    } else if (target && typeof target === 'object' && 'current' in target && target.current) {
      // Ref mode — single element
      enable(target.current);
    }

    return () => {
      // Run all stored cleanups
      cleanups.current.forEach(fn => fn());
      cleanups.current = [];
      if (observerRef.current) {
        observerRef.current.disconnect();
        observerRef.current = null;
      }
    };
  }, [typeof target === 'string' ? target : (target && typeof target === 'object' && 'current' in target ? target.current : undefined)]);
}
