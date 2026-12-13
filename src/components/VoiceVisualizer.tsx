import { useEffect, useRef } from 'react';

interface VoiceVisualizerProps {
  mode: 'idle' | 'listening' | 'speaking' | 'thinking';
  level?: number; // 0..1 optional real audio amplitude
  color?: string;
  barCount?: number;
  height?: number;
}

export function VoiceVisualizer({
  mode,
  level = 0,
  color = '#2563EB',
  barCount = 24,
  height = 48,
}: VoiceVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const modeRef = useRef(mode);
  const levelRef = useRef(level);
  modeRef.current = mode;
  levelRef.current = level;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;

    const render = () => {
      const dpr = window.devicePixelRatio || 1;
      const width = canvas.clientWidth || 240;
      const h = height;
      if (canvas.width !== width * dpr || canvas.height !== h * dpr) {
        canvas.width = width * dpr;
        canvas.height = h * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, h);

      const m = modeRef.current;
      const lv = Math.max(0, Math.min(1, levelRef.current));
      phase += m === 'speaking' ? 0.14 : m === 'listening' ? 0.1 : m === 'thinking' ? 0.08 : 0.03;

      const gap = 3;
      const barWidth = Math.max(2.5, (width - gap * (barCount - 1)) / barCount);

      for (let i = 0; i < barCount; i++) {
        const normPos = i / Math.max(1, barCount - 1);
        const envelope = Math.sin(normPos * Math.PI); // Taper edges symmetrically

        let amp = 0.14;
        if (m === 'idle') {
          amp = 0.12 + 0.06 * Math.sin(phase + i * 0.45);
        } else if (m === 'thinking') {
          amp = 0.2 + 0.25 * (0.5 + 0.5 * Math.sin(phase * 1.4 - i * 0.5));
        } else if (m === 'listening') {
          const reactive = Math.max(0.18, lv * 1.35);
          amp = reactive * (0.55 + 0.45 * Math.abs(Math.sin(phase + i * 0.65)));
        } else if (m === 'speaking') {
          const base = lv > 0.05 ? lv * 1.15 : 0.72;
          amp = base * (0.4 + 0.6 * Math.abs(Math.sin(phase + i * 0.55) * Math.cos(phase * 0.5 - i * 0.2)));
        }

        const barH = Math.max(4, Math.min(h - 4, amp * envelope * (h - 4) + 4));
        const x = i * (barWidth + gap);
        const y = (h - barH) / 2;

        ctx.fillStyle = color;
        ctx.globalAlpha = m === 'idle' ? 0.35 : 0.9;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, barWidth / 2);
        ctx.fill();
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [barCount, color, height]);

  return (
    <canvas
      ref={canvasRef}
      style={{ height: `${height}px` }}
      className="w-full block"
      aria-hidden="true"
    />
  );
}
