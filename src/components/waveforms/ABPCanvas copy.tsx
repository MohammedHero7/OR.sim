import { useEffect, useRef } from 'react';

interface ABPCanvasProps {
  bpSys: number;
  bpDia: number;
  hr: number;
  width?: number;
  height?: number;
}

const COLOR = '#FF5252';
const GRID = 'rgba(255,82,82,0.07)';

export default function ABPCanvas({ bpSys, bpDia, hr, width = 600, height = 60 }: ABPCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bufRef = useRef<number[]>([]);
  const animRef = useRef<number>(0);
  const tRef = useRef(0);
  const lastRef = useRef(0);

  const propsRef = useRef({ bpSys, bpDia, hr });
  propsRef.current = { bpSys, bpDia, hr };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    bufRef.current = new Array<number>(width).fill(0);

    const sampleFor = (tSec: number): number => {
      const { bpSys: s, bpDia: d, hr: h } = propsRef.current;
      if (s <= 0) return 0;

      // Map pressures to screen. baseline = diastolic
      const maxScale = 220;
      const diaY = (d / maxScale) * height * 0.85;
      const sysY = (s / maxScale) * height * 0.85;
      const amp = sysY - diaY;

      const period = 60 / Math.max(h, 30);
      const phase = (tSec % period) / period;

      let y = 0; // delta from diastolic baseline; positive = down (higher pressure)
      if (phase < 0.08) {
        const t = phase / 0.08;
        y = Math.sin(t * Math.PI * 0.5) * amp * 1.9;
      } else if (phase < 0.15) {
        const t = (phase - 0.08) / 0.07;
        y = amp * 1.9 - t * amp * 0.3;
      } else if (phase < 0.25) {
        const t = (phase - 0.15) / 0.10;
        y = amp * 1.6 - t * amp * 0.75;
      } else if (phase < 0.32) {
        const t = (phase - 0.25) / 0.07;
        y = amp * 0.85 + Math.sin(t * Math.PI) * amp * 0.18;
      } else if (phase < 0.7) {
        const t = (phase - 0.32) / 0.38;
        y = amp * 0.85 * (1 - t * 0.9);
      } else {
        y = 0;
      }
      return -y - diaY; // negative because y-axis goes down from bottom
    };

    const render = (now: number) => {
      const buf = bufRef.current;
      if (!lastRef.current) lastRef.current = now;
      const dt = Math.min(100, now - lastRef.current);
      lastRef.current = now;

      const samplesPerSec = 200;
      const advance = Math.max(1, Math.round(dt * 0.08));
      for (let i = 0; i < advance; i++) {
        tRef.current += 1 / samplesPerSec;
        buf.shift();
        buf.push(sampleFor(tRef.current));
      }

      ctx.clearRect(0, 0, width, height);
      ctx.strokeStyle = GRID;
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += 20) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
      }

      ctx.strokeStyle = COLOR;
      ctx.lineWidth = 2.2;
      ctx.shadowColor = COLOR;
      ctx.shadowBlur = 4;
      ctx.beginPath();
      const baseY = height;
      for (let x = 0; x < buf.length; x++) {
        const y = baseY + buf[x];
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.fillStyle = 'rgba(0,0,0,0.9)';
      ctx.fillRect(0, 0, 8, height);

      animRef.current = requestAnimationFrame(render);
    };

    animRef.current = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animRef.current);
  }, [width, height]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className="w-full h-full"
      style={{ display: 'block' }}
    />
  );
}
