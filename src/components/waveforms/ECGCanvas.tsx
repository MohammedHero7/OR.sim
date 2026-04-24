import { useEffect, useRef } from 'react';
import { RhythmType } from '../../types';

interface ECGCanvasProps {
  hr: number;
  rhythm: RhythmType;
  stSegment: number;
  width?: number;
  height?: number;
}

const ECG_COLOR = '#00FF41';
const GRID_COLOR = 'rgba(0,255,65,0.07)';
const GRID_MAJOR = 'rgba(0,255,65,0.15)';

// PQRST template at position in [0, 1]
function pqrst(pos: number, rAmp: number, tAmp: number, stShift: number): number {
  if (pos < 0.06) return 0;
  if (pos < 0.13) {
    // P wave
    const t = (pos - 0.06) / 0.07;
    return -Math.sin(t * Math.PI) * 4;
  }
  if (pos < 0.17) return 0; // PR segment
  if (pos < 0.19) {
    // Q
    const t = (pos - 0.17) / 0.02;
    return t * 6;
  }
  if (pos < 0.23) {
    // R wave (up)
    const t = (pos - 0.19) / 0.04;
    return 6 - Math.sin(t * Math.PI * 0.5) * rAmp;
  }
  if (pos < 0.27) {
    // R decline
    const t = (pos - 0.23) / 0.04;
    return 6 - rAmp + t * rAmp;
  }
  if (pos < 0.30) {
    // S wave
    const t = (pos - 0.27) / 0.03;
    return 6 + Math.sin(t * Math.PI) * 10;
  }
  if (pos < 0.45) return -stShift; // ST segment
  if (pos < 0.58) {
    // T wave
    const t = (pos - 0.45) / 0.13;
    return -stShift - Math.sin(t * Math.PI) * tAmp;
  }
  return 0;
}

function drawGrid(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.strokeStyle = GRID_COLOR;
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 10) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
  }
  for (let y = 0; y < h; y += 10) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }
  ctx.strokeStyle = GRID_MAJOR;
  for (let x = 0; x < w; x += 50) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
  }
  for (let y = 0; y < h; y += 50) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }
}

export default function ECGCanvas({ hr, rhythm, stSegment, width = 600, height = 80 }: ECGCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bufferRef = useRef<number[]>([]);
  const animRef = useRef<number>(0);
  const lastFrameRef = useRef<number>(0);
  const sampleTRef = useRef<number>(0);
  const beatIndexRef = useRef<number>(0);

  // Track current props via ref so the animation loop always sees latest values
  const propsRef = useRef({ hr, rhythm, stSegment });
  propsRef.current = { hr, rhythm, stSegment };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const buffer = new Array<number>(width).fill(0);
    bufferRef.current = buffer;

    const SAMPLE_RATE = 250; // samples per second
    const PIXELS_PER_SAMPLE = 1; // 1 pixel per sample; speed handled by samples/frame

    // Sweep speed: 25mm/s in real world → ~2 px per frame at 60fps feels right
    const samplesPerMs = SAMPLE_RATE / 1000;

    const sampleFor = (tSec: number): number => {
      const p = propsRef.current;
      const { rhythm: r, hr: h, stSegment: st } = p;

      if (r === 'asystole') {
        return (Math.random() - 0.5) * 0.5; // fine wander
      }
      if (r === 'vfib') {
        // Chaotic, continuous, multi-frequency sum
        return (
          Math.sin(tSec * 12 + Math.sin(tSec * 5) * 2) * 22 +
          Math.sin(tSec * 29 + Math.cos(tSec * 7) * 1.5) * 8 +
          (Math.random() - 0.5) * 6
        );
      }
      if (r === 'pea') {
        // Slow wide complex electrical activity without pulse
        const period = 60 / Math.max(h || 40, 30);
        const phase = (tSec % period) / period;
        if (phase < 0.1) return Math.sin(phase * 10 * Math.PI) * 20;
        if (phase < 0.25) return -Math.sin((phase - 0.1) / 0.15 * Math.PI) * 8;
        return 0;
      }
      if (r === 'vt') {
        // Wide, regular, monomorphic
        const period = 60 / Math.max(h, 100);
        const phase = (tSec % period) / period;
        if (phase < 0.25) return Math.sin(phase * 4 * Math.PI) * 30;
        if (phase < 0.5) return -Math.sin((phase - 0.25) * 4 * Math.PI) * 20;
        if (phase < 0.7) return Math.sin((phase - 0.5) * 5 * Math.PI) * 8;
        return 0;
      }
      if (r === 'paced') {
        // Pacing spike + wide QRS
        const period = 60 / Math.max(h, 50);
        const phase = (tSec % period) / period;
        if (phase < 0.005) return -35; // sharp pacer spike
        if (phase < 0.03) return 35;
        if (phase < 0.09) {
          const t = (phase - 0.03) / 0.06;
          return 35 - Math.sin(t * Math.PI * 0.5) * 45;
        }
        if (phase < 0.18) {
          const t = (phase - 0.09) / 0.09;
          return -10 + t * 10;
        }
        if (phase < 0.4) return -st;
        if (phase < 0.58) {
          const t = (phase - 0.4) / 0.18;
          return -st - Math.sin(t * Math.PI) * 10;
        }
        return 0;
      }

      // For NSR-like rhythms: use a beat counter to allow AFib R-R irregularity
      const rAmp = r === 'bradycardia' ? 40 : r === 'tachycardia' ? 30 : 38;
      const tAmp = r === 'peaked_t' ? 22 : r === 'st_elevation' ? 14 : 10;
      const stPx = st * 2;

      const baseHr = Math.max(h, 1);
      let period = 60 / baseHr;
      if (r === 'afib') {
        const beatIdx = Math.floor(tSec / period);
        const seeded = Math.sin(beatIdx * 12.9898) * 43758.5453;
        const jitterFrac = seeded - Math.floor(seeded);
        period = period * (0.7 + jitterFrac * 0.6);
      }
      const phase = (tSec % period) / period;
      let v = pqrst(phase, rAmp, tAmp, stPx);
      if (r === 'afib' && phase < 0.19) {
        v = (Math.random() - 0.5) * 2.5;
      }
      return v;
    };

    const render = (now: number) => {
      const buf = bufferRef.current;
      if (lastFrameRef.current === 0) lastFrameRef.current = now;
      const dt = Math.min(100, now - lastFrameRef.current);
      lastFrameRef.current = now;

      // Advance samples based on dt. ~40 samples per frame at 60fps/250Hz, roughly 2 px scroll speed
      const newSamples = Math.max(1, Math.round(dt * samplesPerMs * 0.3));
      for (let i = 0; i < newSamples; i++) {
        sampleTRef.current += 1 / SAMPLE_RATE;
        const v = sampleFor(sampleTRef.current);
        buf.shift();
        buf.push(v);
      }

      ctx.clearRect(0, 0, width, height);
      drawGrid(ctx, width, height);

      // Draw waveform
      ctx.strokeStyle = ECG_COLOR;
      ctx.lineWidth = 1.8;
      ctx.shadowColor = ECG_COLOR;
      ctx.shadowBlur = 4;
      ctx.beginPath();
      const baseY = height / 2 + 2;
      for (let x = 0; x < buf.length; x++) {
        const y = baseY + buf[x];
        if (x === 0) ctx.moveTo(x * PIXELS_PER_SAMPLE, y);
        else ctx.lineTo(x * PIXELS_PER_SAMPLE, y);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Leading-edge glow
      const leadX = buf.length - 1;
      const leadY = baseY + buf[leadX];
      ctx.fillStyle = ECG_COLOR;
      ctx.shadowColor = ECG_COLOR;
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.arc(leadX, leadY, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Eraser bar just ahead of the sweep (EKG-style sweeping erase)
      ctx.fillStyle = 'rgba(0,0,0,0.9)';
      ctx.fillRect(0, 0, 8, height);

      beatIndexRef.current++;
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
