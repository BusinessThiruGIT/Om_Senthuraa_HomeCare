'use client';
import { useEffect } from 'react';

/**
 * Light 3D, desktop mouse only (phones and reduced-motion visitors are skipped entirely).
 *  .tilt          the card leans toward the pointer; a soft light follows it.
 *  [data-depth]   container whose layers (--px/--py, -1..1) shift by their own depth.
 * One delegated pointermove listener for the whole page, at most one style write per frame.
 * Only CSS variables change; the CSS turns them into transform/translate (GPU, no layout).
 */
export default function DepthEffects() {
  useEffect(() => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let frame = 0;
    let pending: { el: HTMLElement; x: number; y: number } | null = null;
    let tiltEl: HTMLElement | null = null;
    let depthEl: HTMLElement | null = null;

    const flush = () => {
      frame = 0;
      const p = pending;
      pending = null;
      if (!p) return;
      const r = p.el.getBoundingClientRect();
      const nx = Math.max(-1, Math.min(1, ((p.x - r.left) / r.width) * 2 - 1));
      const ny = Math.max(-1, Math.min(1, ((p.y - r.top) / r.height) * 2 - 1));
      p.el.style.setProperty('--px', nx.toFixed(3));
      p.el.style.setProperty('--py', ny.toFixed(3));
    };
    const reset = (el: HTMLElement | null) => {
      if (!el) return;
      el.style.setProperty('--px', '0');
      el.style.setProperty('--py', '0');
      el.removeAttribute('data-active');
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const t = e.target as Element | null;
      const tilt = (t?.closest?.('.tilt') as HTMLElement | null) || null;
      const depth = (t?.closest?.('[data-depth]') as HTMLElement | null) || null;
      if (tilt !== tiltEl) { reset(tiltEl); tiltEl = tilt; tilt?.setAttribute('data-active', ''); }
      if (depth !== depthEl) { reset(depthEl); depthEl = depth; }
      const el = tilt || depth;
      if (!el) return;
      pending = { el, x: e.clientX, y: e.clientY };
      if (!frame) frame = requestAnimationFrame(flush);
    };
    const onLeave = () => { reset(tiltEl); reset(depthEl); tiltEl = depthEl = null; };

    document.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
    };
  }, []);
  return null;
}
