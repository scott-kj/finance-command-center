'use client';

import { useEffect, useRef, useState } from 'react';

interface AnimatedCounterProps {
  target: number;
  /** Animation duration in ms (default 700 — a short settle, not a spectacle) */
  duration?: number;
  prefix?: string;
  formatFn?: (n: number) => string;
}

function defaultFormat(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/** Counts from the previous value to the new one; respects prefers-reduced-motion. */
export default function AnimatedCounter({ target, duration = 700, prefix = '฿', formatFn = defaultFormat }: AnimatedCounterProps) {
  const [display, setDisplay] = useState(() => formatFn(target));
  const fromRef = useRef(target);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const from = fromRef.current;
    if (reduce || from === target) {
      setDisplay(formatFn(target));
      fromRef.current = target;
      return;
    }
    let start: number | null = null;
    const animate = (ts: number) => {
      if (start === null) start = ts;
      const p = Math.min((ts - start) / duration, 1);
      setDisplay(formatFn(from + (target - from) * easeOutCubic(p)));
      if (p < 1) rafRef.current = requestAnimationFrame(animate);
      else fromRef.current = target;
    };
    rafRef.current = requestAnimationFrame(animate);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [target, duration, formatFn]);

  return (
    <span style={{ fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
      {prefix && <span className="cur">{prefix}</span>}
      {display}
    </span>
  );
}
