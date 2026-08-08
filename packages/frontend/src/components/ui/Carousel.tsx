import { useRef, type ReactNode } from 'react';
import { useDragScroll } from '../../hooks/useDragScroll';

interface CarouselProps {
  children: ReactNode;
  /** Gap between items (number = px, or CSS value string) */
  gap?: number | string;
  /** Additional class name (e.g. "carousel-album", "carousel-mix") */
  className?: string;
}

/**
 * Shared horizontal-scroll carousel.
 *
 * Renders a pure flex row with `overflow-x: auto`. Each instance owns its own
 * drag-to-scroll hook via a scoped ref — no CSS selector ambiguity.
 *
 * The only thing that should differ between instances is the card content
 * and the optional className used for child-width CSS rules.
 *
 * @example
 *   <Carousel className="carousel-mix" gap={16}>
 *     {items.map(cat => <MixCard ... />)}
 *   </Carousel>
 */
export default function Carousel({ children, gap = 16, className = '' }: CarouselProps) {
  const ref = useRef<HTMLDivElement>(null);
  useDragScroll(ref);

  return (
    <div
      ref={ref}
      className={`carousel ${className}`.trim()}
      style={{ gap }}
    >
      {children}
    </div>
  );
}
