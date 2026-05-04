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

    // Seeded noise for subtle grain
    function hashNoise(t: number, amp: number): number {
      const h = Math.sin(t * 437.1 + 91.3) * 83472.3;
      return (h - Math.floor(h) - 0.5) * 2 * amp;
    }

    const sampleFor = (tSec: number): number => {
      const { spo2: s, hr: h, isApneic: ap } = propsRef.current;

      if (ap && s < 70) return hashNoise(tSec, 0.8); // faint noise when very low
      if (s <= 0) return 0;

      // Perfusion factor: low SpO2 = weaker pulse amplitude
      const perfusion = Math.min(1, Math.max(0, (s - 55) / 45));
      const amp = Math.max(2, perfusion * (height * 0.35));

      const period = 60 / Math.max(h, 30);
      let phase = (tSec % period) / period;

      // --- Realistic pulse ox plethysmograph ---
      // Phase I: rapid systolic upstroke (arterial inflow)
      if (phase < 0.10) {
        const t = phase / 0.10;
        // Very fast initial rise, slight convexity
        return -Math.pow(Math.sin(t * Math.PI * 0.5), 0.7) * amp * 2.2;
      }
      // Phase II: peak + early decline with dicrotic notch
      if (phase < 0.22) {
        const t = (phase - 0.10) / 0.12;
        // Peak held briefly then decline; notch embedded
        const peakFactor = 1.0 - t * 0.25; // barely decline before notch
        return -amp * 2.2 * peakFactor;
      }
      // Phase III: dicrotic notch (aortic valve closure)
      if (phase < 0.30) {
        const t = (phase - 0.22) / 0.08;
        // Small notch: dip then partial recovery
        const notch = Math.sin(t * Math.PI) * amp * 0.18;
        return -amp * 1.65 + notch;
      }
      // Phase IV: diastolic runoff (exponential decay)
      if (phase < 0.72) {
        const t = (phase - 0.30) / 0.42;
        // Exponential fall-off looks more physiological than linear
        const decay = Math.exp(-t * 4.5);
        return -amp * 1.65 * decay;
      }
      // Phase V: near-baseline before next beat
      return 0;
    };

    const render = (now: number) => {
      const buf = bufRef.current;
      if (!lastRef.current) lastRef.current = now;
      const dt = Math.min(100, now - lastRef.current);
      lastRef.current = now;

      const samplesPerSec = 300;
      const advance = Math.max(1, Math.round(dt * 0.12));
      for (let i = 0; i < advance; i++) {
        tRef.current += 1 / samplesPerSec;
        let v = sampleFor(tRef.current);
        // Add tiny motion artifact
        v += hashNoise(tRef.current * 3, 0.4);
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

      // --- Draw filled pleth with line on top ---
      const baseY = height * 0.78;

      // Fill area under curve (subtle)
      ctx.fillStyle = 'rgba(0,229,255,0.06)';
      ctx.beginPath();
      ctx.moveTo(0, baseY);
      for (let x = 0; x < buf.length; x++) {
        ctx.lineTo(x, baseY + buf[x]);
      }
      ctx.lineTo(buf.length - 1, baseY);
      ctx.closePath();
      ctx.fill();

      // Stroke line
      ctx.strokeStyle = COLOR;
      ctx.lineWidth = 2;
      ctx.shadowColor = COLOR;
      ctx.shadowBlur = 5;
      ctx.lineJoin = 'round';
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
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.arc(leadX, leadY, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Eraser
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
