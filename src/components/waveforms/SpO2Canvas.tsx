import { useEffect, useRef } from 'react';

interface SpO2CanvasProps {
  spo2: number;
  hr: number;
  isApneic: boolean;
  width?: number;
  height?: number;
}

const COLOR = '#00E5FF';
const GRID = 'rgba(0,229,255,0.07)';

export default function SpO2Canvas({ spo2, hr, isApneic, width = 600, height = 70 }: SpO2CanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bufRef = useRef<number[]>([]);
  const animRef = useRef<number>(0);
  const tRef = useRef(0);
  const lastRef = useRef(0);

  const propsRef = useRef({ spo2, hr, isApneic });
  propsRef.current = { spo2, hr, isApneic };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    bufRef.current = new Array<number>(width).fill(0);

    const sampleFor = (tSec: number): number => {
      const { spo2: s, hr: h, isApneic: ap } = propsRef.current;
      if (ap && s < 70) return 0;
      if (s <= 0) return 0;

      // amplitude scales with perfusion quality
      const perfusion = Math.min(1, (s - 60) / 40);
      const amp = Math.max(3, perfusion * (height * 0.38));

      const period = 60 / Math.max(h, 30);
      const phase = (tSec % period) / period;

      // Plethysmograph: rapid systolic upstroke, dicrotic notch, diastolic decay
      if (phase < 0.12) {
        const t = phase / 0.12;
        return -Math.sin(t * Math.PI * 0.5) * amp * 2;
      }
      if (phase < 0.22) {
        const t = (phase - 0.12) / 0.10;
        return -amp * 2 * (1 - t * 0.35);
      }
      if (phase < 0.28) {
        // dicrotic notch
        const t = (phase - 0.22) / 0.06;
        return -amp * 1.3 + Math.sin(t * Math.PI) * amp * 0.25;
      }
      if (phase < 0.55) {
        const t = (phase - 0.28) / 0.27;
        return -amp * 1.3 * (1 - t);
      }
      return 0;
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
      // grid
      ctx.strokeStyle = GRID;
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += 20) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
      }

      ctx.strokeStyle = COLOR;
      ctx.lineWidth = 2.2;
      ctx.shadowColor = COLOR;
      ctx.shadowBlur = 6;
      ctx.beginPath();
      const baseY = height * 0.78;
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
