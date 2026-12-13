import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

/** Width of one scallop (one flag) of the awning, in px. Matches the `awning` utility in index.css. */
const FLAG_WIDTH = 32;
/** How far from the pointer (px) the flags start to fold up. */
const REACH = 180;
/** Share of the remaining gap closed each frame: flags fold up a little faster than they come back down. */
const FOLD_EASE = 0.07;
const UNFOLD_EASE = 0.035;

/**
 * The striped, scalloped shop awning: the brand's signature edge. Same everywhere, in both themes.
 * With `interactive`, each flag folds up slowly as the mouse comes near and drops back once it moves on,
 * so sweeping the pointer sideways leaves a wave behind it.
 */
export function Awning({ className, interactive }: { className?: string; interactive?: boolean }) {
  if (interactive) return <WavingAwning className={className} />;
  return <div className={cn('awning', className)} aria-hidden />;
}

/**
 * One element per flag, each with its own fold (0 = hanging, 1 = hidden above the edge). Targets come from
 * the pointer distance; every animation frame each flag closes part of its gap, written straight to its
 * `translate` so React does not re-render while the pointer moves. Off on touch screens and with reduced motion,
 * like the hero collage.
 */
function WavingAwning({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(() => Math.ceil(window.innerWidth / FLAG_WIDTH));

  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const observer = new ResizeObserver(() => setCount(Math.ceil(box.clientWidth / FLAG_WIDTH)));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const box = ref.current;
    if (!box || matchMedia('(pointer: coarse), (prefers-reduced-motion: reduce)').matches) return;
    const flags = Array.from(box.children) as HTMLElement[];
    const target = new Float32Array(flags.length);
    const current = new Float32Array(flags.length);
    let frame = 0;

    const tick = () => {
      let moving = false;
      flags.forEach((flag, i) => {
        const gap = target[i] - current[i];
        if (Math.abs(gap) < 0.002) current[i] = target[i];
        else {
          current[i] += gap * (gap > 0 ? FOLD_EASE : UNFOLD_EASE);
          moving = true;
        }
        flag.style.translate = `0 ${(-current[i] * 100).toFixed(2)}%`;
      });
      frame = moving ? requestAnimationFrame(tick) : 0;
    };
    const wake = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };

    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const r = box.getBoundingClientRect();
      const dy = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom);
      flags.forEach((_, i) => {
        const dx = e.clientX - (r.left + (i + 0.5) * FLAG_WIDTH);
        // Fully folded close to the pointer, fading out smoothly toward the edge of its reach.
        const t = Math.min(1, Math.max(0, 1 - Math.hypot(dx, dy) / REACH) * 1.6);
        target[i] = t * t * (3 - 2 * t);
      });
      wake();
    };
    const leave = () => {
      target.fill(0);
      wake();
    };

    window.addEventListener('pointermove', move, { passive: true });
    document.documentElement.addEventListener('pointerleave', leave);
    window.addEventListener('blur', leave);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', leave);
      window.removeEventListener('blur', leave);
    };
  }, [count]);

  return (
    <div ref={ref} className={cn('flex h-[18px] overflow-hidden', className)} aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className="awning-flag" />
      ))}
    </div>
  );
}
