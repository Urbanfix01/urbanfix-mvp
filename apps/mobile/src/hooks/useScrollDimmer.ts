import { useCallback, useRef, useState } from 'react';

export function useScrollDimmer() {
  const [dimmed, setDimmed] = useState(false);
  const movement = useRef({ last: 0, anchor: 0, direction: 0 });

  const reset = useCallback(() => {
    movement.current = { last: 0, anchor: 0, direction: 0 };
    setDimmed(false);
  }, []);

  const reportScroll = useCallback((offset: number, maxOffset: number) => {
    const y = Math.min(Math.max(0, offset), Math.max(0, maxOffset));
    if (!Number.isFinite(y)) return;
    if (y <= 8 || maxOffset <= 52) {
      movement.current = { last: y, anchor: y, direction: 0 };
      setDimmed(false);
      return;
    }

    const current = movement.current;
    const direction = Math.sign(y - current.last);
    if (!direction) return;
    if (current.direction !== direction) {
      current.direction = direction;
      current.anchor = current.last;
    }
    current.last = y;
    const distance = y - current.anchor;
    if (distance >= 32) setDimmed(true);
    if (distance <= -12) setDimmed(false);
  }, []);

  return { dimmed, reportScroll, reset };
}
