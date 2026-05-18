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

    function hashNoise(t: number, amp: number): number {
      const h = Math.sin(t * 317.3 + 53.1) * 67891.2;
      return (h - Math.floor(h) - 0.5) * 2 * amp;
    }

    const sampleFor = (tSec: number): number => {
      const p = propsRef.current;
      // No breathing → flat at baseline (0)
      if ((p.isApneic && !p.isIntubated && !p.isMasked) || p.etco2 === 0) {
        return hashNoise(tSec, 0.3); // tiny baseline noise
      }

      // Amplitude: scale EtCO2 value to canvas
      const maxVal = 60; // mmHg scale max
      const ampPx = Math.max(5, (p.etco2 / maxVal) * (height * 0.75));

      const period = 60 / Math.max(p.rr, 4);
      const phase = (tSec % period) / period;

      // --- Bronchospasm: "shark-fin" capnogram ---
      // No clear plateau; slow, sloping rise; elevated baseline possible
      if (p.isBronchospasm) {
        // Phase I–II blend: delayed, sloped rise (obstructive expiratory upstroke)
        if (phase < 0.50) {
          const t = phase / 0.50;
          // Slower, concave rise — no sharp corner
          return -Math.pow(t, 0.6) * ampPx * 0.95;
        }
        // Phase III: minimal plateau, continues gradual rise then sharp fall
        if (phase < 0.60) {
          const t = (phase - 0.50) / 0.10;
          return -ampPx * 0.95 - t * ampPx * 0.08; // slight continued rise
        }
        // Phase 0: rapid inspiratory downstroke
        if (phase < 0.68) {
          const t = (phase - 0.60) / 0.08;
          return -ampPx * 1.03 * (1 - t);
        }
        return 0;
      }

      // --- Normal capnogram ---
      // Phase I: inspiration / early expiration — flat baseline at zero
      if (phase < 0.08) {
        // Slight CO2 from dead space, nearly zero
        const t = phase / 0.08;
        return -t * ampPx * 0.02;
      }
      // Phase II: expiratory upstroke — rapid, steep rise
      // Transition from dead space to alveolar gas
      if (phase < 0.22) {
        const t = (phase - 0.08) / 0.14;
        // Very steep near-exponential rise, then linear
        const rise = (t < 0.3)
          ? Math.pow(t / 0.3, 2) * 0.3
          : 0.3 + (t - 0.3) / 0.7 * 0.7;
        return -(0.02 + rise * 0.98) * ampPx;
      }
      // Phase III: alveolar plateau with alpha angle (slight upward slope)
      // Represents alveolar emptying; should be nearly flat with slight rise
      if (phase < 0.55) {
        const t = (phase - 0.22) / 0.33;
        // Alpha angle: ~110-120° in health; rendered as slight positive slope
        const plateau = 1.0 + t * 0.06;
        return -plateau * ampPx;
      }
      // Phase 0: inspiratory downstroke — rapid, nearly vertical fall
      // CO2 drops to zero as fresh gas enters
      if (phase < 0.65) {
        const t = (phase - 0.55) / 0.10;
        // Sharp fall, slight convexity
        return -ampPx * 1.06 * (1 - Math.pow(t, 0.6));
      }
      // End-inspiration: back to baseline
      return 0;
    };

    const render = (now: number) => {
      const buf = bufRef.current;
      if (!lastRef.current) lastRef.current = now;
      const dt = Math.min(100, now - lastRef.current);
      lastRef.current = now;

      const samplesPerSec = 150;
      const advance = Math.max(1, Math.round(dt * 0.05));
      for (let i = 0; i < advance; i++) {
        tRef.current += 1 / samplesPerSec;
        let v = sampleFor(tRef.current);
        // Tiny measurement noise
        v += hashNoise(tRef.current * 4, 0.35);
        buf.shift();
        buf.push(v);
      }

      ctx.clearRect(0, 0, width, height);

      // Grid
      ctx.strokeStyle = GRID;
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += 20) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
      }

      // --- Draw capnogram ---
      ctx.strokeStyle = COLOR;
      ctx.lineWidth = 2.2;
      ctx.shadowColor = COLOR;
      ctx.shadowBlur = 3;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      const baseY = height - 6; // baseline near bottom
      ctx.beginPath();
      for (let x = 0; x < buf.length; x++) {
        const y = baseY + buf[x];
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Leading dot
      const leadX = buf.length - 1;
      const leadY = baseY + buf[leadX];
      ctx.fillStyle = COLOR;
      ctx.shadowColor = COLOR;
      ctx.shadowBlur = 5;
      ctx.beginPath();
      ctx.arc(leadX, leadY, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Eraser bar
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
