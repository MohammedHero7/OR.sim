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

/* ------------------------------------------------------------------ */
/*  Helpers                                                           */
/* ------------------------------------------------------------------ */

function noise(t: number, amp: number): number {
  // Pseudo-random hash for deterministic noise
  const h = Math.sin(t * 127.1 + 311.7) * 43758.5453;
  return (h - Math.floor(h) - 0.5) * 2 * amp;
}

function baselineWander(t: number): number {
  return Math.sin(t * 0.35) * 1.2 + Math.sin(t * 0.17 + 1) * 0.7;
}

function muscleNoise(t: number): number {
  return noise(t, 0.6) + noise(t * 2.7, 0.3);
}

/** Realistic PQRST for normal sinus-like beats.
 *  Returns amplitude in pixels relative to baseline.
 *  Phase ∈ [0,1] across one cardiac cycle.
 */
function pqrstNormal(phase: number, rAmp: number, tAmp: number, stShift: number): number {
  // P wave: small, rounded, ~0.09s → phase ~0.12
  if (phase < 0.12) {
    const t = phase / 0.12;
    // Gaussian-ish smooth bump
    return -Math.exp(-Math.pow((t - 0.5) / 0.35, 2)) * 4.5;
  }
  // PR segment: flat baseline
  if (phase < 0.17) return 0;
  // Q: tiny downward notch before R
  if (phase < 0.185) {
    const t = (phase - 0.17) / 0.015;
    return t * 5; // small downward Q
  }
  // R: sharp upstroke to tall peak
  if (phase < 0.22) {
    const t = (phase - 0.185) / 0.035;
    return 5 - Math.sin(t * Math.PI * 0.5) * rAmp;
  }
  // R→S transition: steep fall through baseline
  if (phase < 0.27) {
    const t = (phase - 0.22) / 0.05;
    // Overshoot below baseline then recover toward S
    return 5 - rAmp + t * (rAmp + 10);
  }
  // S: deep but narrow
  if (phase < 0.32) {
    const t = (phase - 0.27) / 0.05;
    return 10 - Math.sin(t * Math.PI) * 12; // S wave ~12 px deep
  }
  // J-point / ST segment: flat, shifted by stShift
  if (phase < 0.48) return -stShift;
  // T wave: asymmetric — slow rising limb, faster falling limb
  if (phase < 0.68) {
    const t = (phase - 0.48) / 0.20; // normalize to [0,1]
    // Asymmetric sine: power < 1 stretches first half
    const asym = Math.pow(Math.sin(t * Math.PI), 0.75);
    return -stShift - asym * tAmp;
  }
  // Isoelectric tail
  return 0;
}

/** PQRST with prominent Q and absent R (deep S dominant) */
function pqrstBradycardia(phase: number, rAmp: number, tAmp: number, stShift: number): number {
  if (phase < 0.12) {
    const t = phase / 0.12;
    return -Math.exp(-Math.pow((t - 0.5) / 0.35, 2)) * 5;
  }
  if (phase < 0.17) return 0;
  if (phase < 0.19) {
    const t = (phase - 0.17) / 0.02;
    return t * 6;
  }
  if (phase < 0.24) {
    const t = (phase - 0.19) / 0.05;
    return 6 - Math.sin(t * Math.PI * 0.5) * rAmp * 0.9;
  }
  if (phase < 0.32) {
    const t = (phase - 0.24) / 0.08;
    // Deeper, broader S
    return 6 - rAmp * 0.9 + Math.sin(t * Math.PI) * 16;
  }
  if (phase < 0.50) return -stShift;
  if (phase < 0.72) {
    const t = (phase - 0.50) / 0.22;
    const asym = Math.pow(Math.sin(t * Math.PI), 0.75);
    return -stShift - asym * tAmp * 1.3;
  }
  return 0;
}

/** Wide bizarre QRS for VT / PEA */
function pqrstWide(phase: number, amp: number): number {
  if (phase < 0.03) return 0;
  if (phase < 0.18) {
    const t = (phase - 0.03) / 0.15;
    // Monophasic R or RS
    return -Math.sin(t * Math.PI) * amp;
  }
  if (phase < 0.30) {
    const t = (phase - 0.18) / 0.12;
    return -amp * 0.3 * (1 - t);
  }
  return 0;
}

/** Pacer spike + wide QRS */
function pqrstPaced(phase: number, rAmp: number, tAmp: number, stShift: number): number {
  // Very sharp pacer spike
  if (phase < 0.005) return -40;
  if (phase < 0.008) return 35;
  // Immediate wide QRS
  if (phase < 0.04) {
    const t = (phase - 0.008) / 0.032;
    return 35 - Math.sin(t * Math.PI * 0.5) * (rAmp + 10);
  }
  if (phase < 0.10) {
    const t = (phase - 0.04) / 0.06;
    return 35 - rAmp - 10 + Math.sin(t * Math.PI) * 14;
  }
  if (phase < 0.30) return -stShift;
  if (phase < 0.55) {
    const t = (phase - 0.30) / 0.25;
    const asym = Math.pow(Math.sin(t * Math.PI), 0.75);
    return -stShift - asym * tAmp;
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

/* ------------------------------------------------------------------ */
/*  Component                                                         */
/* ------------------------------------------------------------------ */

export default function ECGCanvas({ hr, rhythm, stSegment, width = 600, height = 80 }: ECGCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bufferRef = useRef<number[]>([]);
  const animRef = useRef<number>(0);
  const lastFrameRef = useRef<number>(0);
  const sampleTRef = useRef<number>(0);

  const propsRef = useRef({ hr, rhythm, stSegment });
  propsRef.current = { hr, rhythm, stSegment };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const buffer = new Array<number>(width).fill(0);
    bufferRef.current = buffer;

    const SAMPLE_RATE = 500; // higher for sharp QRS detail

    const sampleFor = (tSec: number): number => {
      const p = propsRef.current;
      const { rhythm: r, hr: h, stSegment: st } = p;

      // --- Asystole: almost flat with micro-wander ---
      if (r === 'asystole') {
        return baselineWander(tSec) * 0.15 + noise(tSec, 0.3);
      }

      // --- V-Fib: chaotic coarse/fine undulations ---
      if (r === 'vfib') {
        const coarse = 20 + (h < 150 ? 10 : 0); // amplitude
        return (
          Math.sin(tSec * 11 + Math.sin(tSec * 6.7) * 3) * coarse +
          Math.sin(tSec * 24 + Math.cos(tSec * 9) * 2) * (coarse * 0.4) +
          noise(tSec, coarse * 0.25)
        );
      }

      // --- PEA: slow wide complexes, bizarre shape ---
      if (r === 'pea') {
        const rate = Math.max(h || 40, 30);
        const period = 60 / rate;
        const phase = (tSec % period) / period;
        if (phase < 0.25) {
          const t = phase / 0.25;
          // Wide monophasic R
          return -Math.sin(t * Math.PI) * 18 + noise(tSec, 1.5);
        }
        if (phase < 0.40) {
          const t = (phase - 0.25) / 0.15;
          return -18 * 0.2 * (1 - t) + noise(tSec, 1);
        }
        return noise(tSec, 0.5) + baselineWander(tSec) * 0.3;
      }

      // --- VT: regular wide complex tachycardia ---
      if (r === 'vt') {
        const period = 60 / Math.max(h, 100);
        const phase = (tSec % period) / period;
        return pqrstWide(phase, 28) + noise(tSec, 1);
      }

      // --- Paced: sharp spike + wide QRS ---
      if (r === 'paced') {
        const period = 60 / Math.max(h, 50);
        const phase = (tSec % period) / period;
        return pqrstPaced(phase, 30, 10, st * 2) + noise(tSec, 0.5);
      }

      // --- NSR-like rhythms ---
      const baseHr = Math.max(h, 1);
      let period = 60 / baseHr;

      // AFib: irregularly irregular
      let phase: number;
      let inAfibQRS = false;
      if (r === 'afib') {
        // Use a beat accumulator for true irregularity
        // We can't store state easily, so use a deterministic hash based on floor(tSec/period)
        const beatIdx = Math.floor(tSec / period);
        const seeded = Math.sin(beatIdx * 12.9898 + 78.233) * 43758.5453;
        const jitterFrac = seeded - Math.floor(seeded);
        const thisPeriod = period * (0.65 + jitterFrac * 0.55); // 65%-120% of regular
        phase = (tSec % thisPeriod) / thisPeriod;
        // Replace P wave window with fibrillatory baseline
        if (phase < 0.17) {
          // Fine chaotic oscillations instead of P
          return (Math.sin(tSec * 18) + Math.sin(tSec * 27 + 2) * 0.6 + noise(tSec, 1.2)) * 1.8;
        }
        inAfibQRS = true;
      } else {
        phase = (tSec % period) / period;
      }

      // Beat morphology params
      let rAmp = r === 'bradycardia' ? 42 : r === 'tachycardia' ? 32 : 38;
      let tAmp = r === 'peaked_t' ? 20 : r === 'st_elevation' ? 12 : 10;
      const stPx = st * 2.5;

      let v: number;
      if (r === 'bradycardia') {
        v = pqrstBradycardia(phase, rAmp, tAmp, stPx);
      } else {
        v = pqrstNormal(phase, rAmp, tAmp, stPx);
      }

      // Add subtle noise & wander to everything except asystole/vfib
      v += baselineWander(tSec) * 0.5 + muscleNoise(tSec) * 0.8;

      return v;
    };

    const render = (now: number) => {
      const buf = bufferRef.current;
      if (lastFrameRef.current === 0) lastFrameRef.current = now;
      const dt = Math.min(100, now - lastFrameRef.current);
      lastFrameRef.current = now;

      // 25 mm/s sweep: ~2 px per frame @60fps → ~120 samples/frame @500Hz
      const samplesToAdd = Math.max(1, Math.round(dt * (SAMPLE_RATE / 1000) * 0.5));
      for (let i = 0; i < samplesToAdd; i++) {
        sampleTRef.current += 1 / SAMPLE_RATE;
        const v = sampleFor(sampleTRef.current);
        buf.shift();
        buf.push(v);
      }

      ctx.clearRect(0, 0, width, height);
      drawGrid(ctx, width, height);

      // --- Draw waveform with slight thickness variation ---
      ctx.strokeStyle = ECG_COLOR;
      ctx.lineWidth = 1.6;
      ctx.shadowColor = ECG_COLOR;
      ctx.shadowBlur = 3;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      const baseY = height / 2;
      ctx.beginPath();
      for (let x = 0; x < buf.length; x++) {
        const y = baseY + buf[x];
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      // --- Leading-edge phosphor glow dot ---
      const leadX = buf.length - 1;
      const leadY = baseY + buf[leadX];
      ctx.fillStyle = ECG_COLOR;
      ctx.shadowColor = ECG_COLOR;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(leadX, leadY, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // --- CRT-style eraser bar ---
      ctx.fillStyle = 'rgba(0,0,0,0.92)';
      ctx.fillRect(0, 0, 10, height);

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
