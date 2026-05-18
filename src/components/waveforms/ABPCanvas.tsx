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

    function hashNoise(t: number, amp: number): number {
      const h = Math.sin(t * 631.1 + 17.7) * 54231.7;
      return (h - Math.floor(h) - 0.5) * 2 * amp;
    }

    const sampleFor = (tSec: number): number => {
      const { bpSys: s, bpDia: d, hr: h } = propsRef.current;
      if (s <= 0 || d <= 0) return 0;

      // Scale pressures to canvas coordinates
      // baseline (diastolic) sits near bottom; waveform rises upward (negative Y)
      const maxScale = 220;
      const diaY = (d / maxScale) * (height * 0.82);
      const sysY = (s / maxScale) * (height * 0.82);
      const amp = sysY - diaY; // amplitude of the pulse

      const period = 60 / Math.max(h, 30);
      const phase = (tSec % period) / period;

      let y = 0; // positive = upward (higher pressure)

      // Phase 1: sharp systolic upstroke (anacrotic limb)
      // Very rapid ejection → steep near-vertical rise
      if (phase < 0.06) {
        const t = phase / 0.06;
        // Start with slight delay then explosive rise
        y = Math.pow(t, 0.45) * amp * 2.0;
      }
      // Phase 2: systolic peak — rounded summit
      else if (phase < 0.14) {
        const t = (phase - 0.06) / 0.08;
        // Rounded top, slight overshoot then settle
        const peak = amp * 2.0;
        y = peak - Math.sin(t * Math.PI) * amp * 0.08;
      }
      // Phase 3: early decline to dicrotic notch
      else if (phase < 0.22) {
        const t = (phase - 0.14) / 0.08;
        y = amp * 1.92 * (1 - t * 0.45);
      }
      // Phase 4: dicrotic notch (incisura)
      // Aortic valve closure creates small downward notch
      else if (phase < 0.30) {
        const t = (phase - 0.22) / 0.08;
        const beforeNotch = amp * 1.05;
        // Small V-shaped notch
        const notchDepth = amp * 0.12;
        const notch = (t < 0.5)
          ? -t * 2 * notchDepth
          : -notchDepth + (t - 0.5) * 2 * notchDepth;
        y = beforeNotch + notch;
      }
      // Phase 5: diastolic decline (dicrotic limb) — exponential decay
      else if (phase < 0.80) {
        const t = (phase - 0.30) / 0.50;
        // Start from post-notch level, decay exponentially toward diastolic
        const start = amp * 1.05;
        const decay = Math.exp(-t * 3.8);
        y = start * decay;
      }
      // Rest: at/near baseline
      else {
        y = 0;
      }

      // Small superimposed oscillations (reflections / resonance)
      if (phase > 0.10 && phase < 0.55) {
        y += Math.sin(phase * 40) * amp * 0.03;
      }

      // Return negative because canvas Y increases downward
      // We want the waveform to draw upward from the bottom baseline
      return -(y + diaY);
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
        v += hashNoise(tRef.current * 2, 0.5); // tiny catheter noise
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

      // --- Draw filled area + line ---
      const baseY = height;

      // Fill under curve (very subtle)
      ctx.fillStyle = 'rgba(255,82,82,0.05)';
      ctx.beginPath();
      ctx.moveTo(0, baseY);
      for (let x = 0; x < buf.length; x++) {
        ctx.lineTo(x, baseY + buf[x]);
      }
      ctx.lineTo(buf.length - 1, baseY);
      ctx.closePath();
      ctx.fill();

      // Main line
      ctx.strokeStyle = COLOR;
      ctx.lineWidth = 2;
      ctx.shadowColor = COLOR;
      ctx.shadowBlur = 4;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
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
