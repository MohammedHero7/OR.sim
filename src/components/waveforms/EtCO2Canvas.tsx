import { useEffect, useRef } from 'react';

interface EtCO2CanvasProps {
  etco2: number;
  rr: number;
  isApneic: boolean;
  isIntubated: boolean;
  isMasked: boolean;
  isBronchospasm?: boolean;
  width?: number;
  height?: number;
}

const COLOR = '#FFEB3B';
const GRID = 'rgba(255,235,59,0.07)';

export default function EtCO2Canvas({
  etco2, rr, isApneic, isIntubated, isMasked, isBronchospasm = false, width = 600, height = 70,
}: EtCO2CanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bufRef = useRef<number[]>([]);
  const animRef = useRef<number>(0);
  const tRef = useRef(0);
  const lastRef = useRef(0);

  const propsRef = useRef({ etco2, rr, isApneic, isIntubated, isMasked, isBronchospasm });
  propsRef.current = { etco2, rr, isApneic, isIntubated, isMasked, isBronchospasm };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    bufRef.current = new Array<number>(width).fill(0);

    const sampleFor = (tSec: number): number => {
      const p = propsRef.current;
      if ((p.isApneic && !p.isIntubated && !p.isMasked) || p.etco2 === 0) return 0;

      const amp = Math.max(4, (p.etco2 / 50) * (height * 0.75));
      const period = 60 / Math.max(p.rr, 4);
      const phase = (tSec % period) / period;

      if (p.isBronchospasm) {
        // Shark-fin: slow rise, no plateau, then fast fall
        if (phase < 0.55) {
          const t = phase / 0.55;
          return -Math.pow(t, 1.6) * amp;
        }
        if (phase < 0.62) {
          const t = (phase - 0.55) / 0.07;
          return -amp * (1 - t);
        }
        return 0;
      }

      // Normal square capnogram
      if (phase < 0.06) {
        const t = phase / 0.06;
        return -t * amp;
      }
      if (phase < 0.48) {
        // plateau with slight upward slope (alpha angle)
        const t = (phase - 0.06) / 0.42;
        return -amp - t * (amp * 0.05);
      }
      if (phase < 0.54) {
        const t = (phase - 0.48) / 0.06;
        return -amp * 1.05 * (1 - t);
      }
      return 0;
    };

    const render = (now: number) => {
      const buf = bufRef.current;
      if (!lastRef.current) lastRef.current = now;
      const dt = Math.min(100, now - lastRef.current);
      lastRef.current = now;

      const samplesPerSec = 120;
      const advance = Math.max(1, Math.round(dt * 0.04));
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
      ctx.shadowBlur = 3;
      ctx.beginPath();
      const baseY = height - 8;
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
