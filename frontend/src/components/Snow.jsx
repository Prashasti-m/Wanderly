import React, { useEffect, useRef } from 'react';
import { prefersStill } from '../hooks/useScene';

/**
 * Light snowfall on a canvas. Flakes have a depth: near ones are larger, softer and faster.
 * The pointer leans the wind and scrolling lifts the flakes. Sleeps off screen and is left out
 * entirely with reduced motion. `depth` is the [far, near] range this layer covers.
 */
export default function Snow({ density = 1, depth = [0, 1], className = '' }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || prefersStill()) return undefined;
    const context = canvas.getContext('2d');
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 32;
    const brush = sprite.getContext('2d');
    const glow = brush.createRadialGradient(16, 16, 0, 16, 16, 16);
    glow.addColorStop(0, 'rgba(255,255,255,1)');
    glow.addColorStop(0.35, 'rgba(255,255,255,0.85)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    brush.fillStyle = glow;
    brush.fillRect(0, 0, 32, 32);

    let width = 0;
    let height = 0;
    let flakes = [];
    let frame = 0;
    let last = 0;
    let wind = 0;
    let lean = 0;
    let lift = 0;
    let scrolled = window.scrollY;

    const flake = (anywhere) => {
      const z = depth[0] + Math.random() * (depth[1] - depth[0]);
      return {
        x: Math.random() * (width + 80) - 40,
        y: anywhere ? Math.random() * height : -12,
        z,
        size: 2.2 + z ** 2 * 8.5,
        fall: 14 + z * 40 + Math.random() * 10,
        sway: 5 + Math.random() * 13,
        turn: Math.random() * 6.28,
        pace: 0.35 + Math.random() * 0.6,
        alpha: 0.42 + (1 - Math.abs(z - 0.45)) * 0.42,
      };
    };

    const measure = () => {
      const scale = Math.min(1.5, window.devicePixelRatio || 1);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width * scale;
      canvas.height = height * scale;
      context.setTransform(scale, 0, 0, scale, 0, 0);
      const amount = Math.round(Math.min(170, (width * height) / 9500) * density);
      flakes = Array.from({ length: amount }, () => flake(true));
    };

    const tick = (time) => {
      const dt = Math.min(0.05, last ? (time - last) / 1000 : 0.016);
      last = time;
      const moved = window.scrollY - scrolled;
      scrolled = window.scrollY;
      lift += (moved * 1.4 - lift) * 0.12;
      wind += (lean - wind) * 0.02;
      context.clearRect(0, 0, width, height);
      flakes.forEach((f, index) => {
        f.turn += dt * f.pace;
        f.y += f.fall * dt - lift * f.z * 0.6;
        f.x += (Math.sin(f.turn) * f.sway + (8 + wind * 46) * (0.3 + f.z)) * dt;
        if (f.y > height + 14 || f.y < -60) flakes[index] = { ...flake(false), y: f.y < 0 ? height + 10 : -12 };
        else if (f.x > width + 44) f.x = -40;
        else if (f.x < -44) f.x = width + 40;
        context.globalAlpha = f.alpha;
        context.drawImage(sprite, f.x - f.size / 2, f.y - f.size / 2, f.size, f.size);
      });
      frame = requestAnimationFrame(tick);
    };

    const onPointer = (event) => {
      if (event.pointerType === 'mouse') lean = (event.clientX / window.innerWidth) * 2 - 1;
    };
    const visibility = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
      scrolled = window.scrollY;
      if (entry.isIntersecting) frame = requestAnimationFrame(tick);
    });
    measure();
    visibility.observe(canvas);
    const size = new ResizeObserver(measure);
    size.observe(canvas);
    window.addEventListener('pointermove', onPointer, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      visibility.disconnect();
      size.disconnect();
      window.removeEventListener('pointermove', onPointer);
    };
  }, [density, depth[0], depth[1]]);

  return <canvas ref={ref} aria-hidden="true" className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} />;
}
