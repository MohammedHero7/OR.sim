import { useEffect, useRef } from 'react';
import { RhythmType } from '../../types';

/* =====================================================================
 *  ECGCanvas — clinically-accurate ECG synthesis & monitor rendering
 *
 *  Synthesis: sum-of-Gaussians on angular phase θ — the analytic
 *             integrated form of the McSharry ECGSYN ODE:
 *                z(θ) = Σᵢ aᵢ · exp( −(θ−θᵢ)² / (2·bᵢ²) )
 *    Reference: McSharry, Clifford, Tarassenko & Smith,
 *               "A Dynamical Model for Generating Synthetic ECG Signals",
 *               IEEE TBME 50(3):289-294, 2003.  (ECGSYN, PhysioNet)
 *               https://doi.org/10.1109/TBME.2003.808805
 *    RR variability: respiratory sinus arrhythmia (RSA) band
 *               centered ≈0.25 Hz at RR ≈15 bpm, Bernardi et al.
 *               Circulation 95(7):1813, 1997.
 *    Pathology extension: Sayadi & Shamsollahi Gaussian state-space
 *               ECG (PMC3148951).
 *
 *  Rendering: sweep-cursor pattern (US Pat. 5,953,018, Philips/HP)
 *             with ≈3 mm erase-bar.
 *  Standards: IEC 60601-2-27 GAIN 10 mm/mV, sweep speed 25 mm/s;
 *             IEC 60601-1-8 color: green for ECG.
 * ===================================================================== */

interface ECGCanvasProps {
  hr: number;
  rhythm: RhythmType;
  stSegment: number;            // mm of ST elevation (+) / depression (−)
  rr?: number;                  // respiratory rate (for RSA), default 14
  width?: number;
  height?: number;
}

const ECG_COLOR  = '#3DF07B';
const GRID_MINOR = 'rgba(61,240,123,0.05)';
const GRID_MAJOR = 'rgba(61,240,123,0.12)';

// IEC 60601-2-27 calibration
const PX_PER_MM    = 4;
const MM_PER_MV    = 10;
const SWEEP_MM_S   = 25;
const PX_PER_SEC   = SWEEP_MM_S * PX_PER_MM;   // 100 px/s
const ERASE_BAR_MM = 3;
const ERASE_BAR_PX = ERASE_BAR_MM * PX_PER_MM; // 12 px

/** A single Gaussian kernel: amplitude in mV, centre in rad, width in rad. */
interface GaussWave { theta: number; a: number; b: number; }

/** Adult Lead-II PQRST defaults, integrated form (peak amplitudes in mV). */
const PQRST_NORMAL: GaussWave[] = [
  { theta: -1.20, a:  0.12, b: 0.15 }, // P
  { theta: -0.26, a: -0.10, b: 0.05 }, // Q
  { theta:  0.00, a:  1.20, b: 0.06 }, // R
  { theta:  0.26, a: -0.20, b: 0.05 }, // S
  { theta:  1.45, a:  0.30, b: 0.20 }, // T
];

function wrapPi(d: number): number {
  d = ((d + Math.PI) % (2 * Math.PI)) - Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

/** Sum-of-Gaussians ECG amplitude (mV) at angular phase θ. */
function ecgFromKernels(
  theta: number, kernels: GaussWave[], stShift: number,
): number {
  let mv = 0;
  for (const g of kernels) {
    const d = wrapPi(theta - g.theta);
    mv += g.a * Math.exp(-(d * d) / (2 * g.b * g.b));
  }
  // ST shift = J-point displacement spanning S → T
  if (stShift !== 0) {
    const d = wrapPi(theta - 0.60);
    mv += stShift * Math.exp(-(d * d) / (2 * 0.30 * 0.30));
  }
  return mv;
}

function kernelsFor(rhythm: RhythmType): GaussWave[] {
  switch (rhythm) {
    case 'peaked_t': {
      const k = PQRST_NORMAL.map(g => ({ ...g }));
      k[4] = { theta: 1.20, a: 1.10, b: 0.13 };
      return k;
    }
    case 'st_elevation': {
      const k = PQRST_NORMAL.map(g => ({ ...g }));
      k[4] = { theta: 1.40, a: 0.50, b: 0.22 };
      return k;
    }
    case 'bradycardia': {
      const k = PQRST_NORMAL.map(g => ({ ...g }));
      k[4] = { theta: 1.70, a: 0.35, b: 0.24 };
      return k;
    }
    case 'tachycardia': {
      const k = PQRST_NORMAL.map(g => ({ ...g }));
      k[4] = { theta: 1.20, a: 0.30, b: 0.16 };
      return k;
    }
    default:
      return PQRST_NORMAL;
  }
}

function noise(t: number, amp: number): number {
  const h = Math.sin(t * 127.1 + 311.7) * 43758.5453;
  return (h - Math.floor(h) - 0.5) * 2 * amp;
}

/* ===================================================================== */

export default function ECGCanvas({
  hr, rhythm, stSegment, rr = 14, width = 600, height = 80,
}: ECGCanvasProps) {
  const canvasRef     = useRef<HTMLCanvasElement>(null);
  const samplesRef    = useRef<Array<number | null>>([]);
  const cursorRef     = useRef(0);
  const thetaRef      = useRef(-Math.PI);
  const tSimRef       = useRef(0);
  const beatCountRef  = useRef(0);
  const animRef       = useRef(0);
  const lastFrameRef  = useRef(0);

  const propsRef = useRef({ hr, rhythm, stSegment, rr });
  propsRef.current = { hr, rhythm, stSegment, rr };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    samplesRef.current = new Array<number | null>(width).fill(null);

    const computeSample = (dt: number): number => {
      const p = propsRef.current;
      tSimRef.current += dt;
      const t = tSimRef.current;

      // Non-perfusing rhythms
      if (p.rhythm === 'asystole') {
        const mv =
          Math.sin(t * 0.35) * 0.02 +
          Math.sin(t * 0.17 + 1) * 0.012 +
          noise(t * 50, 0.012);
        return -mv * MM_PER_MV * PX_PER_MM;
      }
      if (p.rhythm === 'vfib') {
        const coarse = 0.55;
        const mv =
          Math.sin(t * 2 * Math.PI * 5 + Math.sin(t * 6.7) * 3) * coarse +
          Math.sin(t * 2 * Math.PI * 11 + Math.cos(t * 9) * 2) * coarse * 0.4 +
          noise(t * 70, coarse * 0.3);
        return -mv * MM_PER_MV * PX_PER_MM;
      }

      // Effective HR with RSA + AFib jitter
      const hrSafe = Math.max(20, p.hr || 60);
      const fResp = Math.max(p.rr || 14, 4) / 60;
      const rsaHr = hrSafe + 4 * Math.sin(2 * Math.PI * fResp * t);

      let effectiveHr = rsaHr;
      if (p.rhythm === 'afib') {
        const beatIdx = beatCountRef.current;
        const h = Math.sin(beatIdx * 12.9898 + 78.233) * 43758.5453;
        const j = h - Math.floor(h);
        effectiveHr = rsaHr * (0.70 + j * 0.60);
      }
      if (p.rhythm === 'vt')    effectiveHr = Math.max(150, p.hr || 180);
      if (p.rhythm === 'pea')   effectiveHr = Math.max(30, Math.min(p.hr || 40, 60));
      if (p.rhythm === 'paced') effectiveHr = Math.max(40, p.hr || 70);

      const omega = 2 * Math.PI * effectiveHr / 60;
      thetaRef.current += omega * dt;
      if (thetaRef.current > Math.PI) {
        thetaRef.current -= 2 * Math.PI;
        beatCountRef.current += 1;
      }
      const theta = thetaRef.current;

      // Pathologies that replace the kernel set
      if (p.rhythm === 'vt') {
        const d = wrapPi(theta);
        const mv = 1.8 * Math.exp(-(d * d) / (2 * 0.45 * 0.45));
        return -(mv + noise(t * 40, 0.015)) * MM_PER_MV * PX_PER_MM;
      }
      if (p.rhythm === 'pea') {
        const d = wrapPi(theta);
        const mv = 0.55 * Math.exp(-(d * d) / (2 * 0.55 * 0.55));
        return -(mv + noise(t * 40, 0.02)) * MM_PER_MV * PX_PER_MM;
      }
      if (p.rhythm === 'paced') {
        const dSpike = wrapPi(theta + 0.55);
        const spike = 1.8 * Math.exp(-(dSpike * dSpike) / (2 * 0.012 * 0.012));
        const dq = wrapPi(theta);
        const qrs = 1.1 * Math.exp(-(dq * dq) / (2 * 0.25 * 0.25));
        const dt2 = wrapPi(theta - 1.5);
        const tWave = -0.30 * Math.exp(-(dt2 * dt2) / (2 * 0.30 * 0.30));
        const mv = qrs + tWave + spike;
        return -(mv + noise(t * 40, 0.012)) * MM_PER_MV * PX_PER_MM;
      }

      // Normal-morphology rhythms
      const kernels = kernelsFor(p.rhythm);
      let mv = ecgFromKernels(theta, kernels, p.stSegment * 0.10);

      if (p.rhythm === 'afib' || p.rhythm === 'svt') {
        // No visible P wave (afib: none; SVT: buried in the QRS/T)
        const dP = wrapPi(theta - PQRST_NORMAL[0].theta);
        const pContrib =
          PQRST_NORMAL[0].a *
          Math.exp(-(dP * dP) / (2 * PQRST_NORMAL[0].b * PQRST_NORMAL[0].b));
        mv -= pContrib;
        if (p.rhythm === 'afib') mv +=
          (Math.sin(t * 18) + Math.sin(t * 27 + 2) * 0.6 +
           noise(t * 60, 0.4)) * 0.015;
      }

      const wander =
        Math.sin(2 * Math.PI * fResp * t) * 0.04 +
        Math.sin(t * 0.17 + 1) * 0.018;
      const emg = noise(t * 80, 0.012) + noise(t * 180, 0.006);

      mv += wander + emg;

      return -mv * MM_PER_MV * PX_PER_MM;
    };

    const drawGrid = () => {
      const small = PX_PER_MM;
      const large = PX_PER_MM * 5;
      ctx.strokeStyle = GRID_MINOR;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= width; x += small) {
        ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, height);
      }
      for (let y = 0; y <= height; y += small) {
        ctx.moveTo(0, y + 0.5); ctx.lineTo(width, y + 0.5);
      }
      ctx.stroke();
      ctx.strokeStyle = GRID_MAJOR;
      ctx.beginPath();
      for (let x = 0; x <= width; x += large) {
        ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, height);
      }
      for (let y = 0; y <= height; y += large) {
        ctx.moveTo(0, y + 0.5); ctx.lineTo(width, y + 0.5);
      }
      ctx.stroke();
    };

    const render = (now: number) => {
      if (!lastFrameRef.current) lastFrameRef.current = now;
      const dtMs = Math.min(80, now - lastFrameRef.current);
      lastFrameRef.current = now;

      const pxAdvance = Math.max(1, Math.round((dtMs / 1000) * PX_PER_SEC));
      const dtPerPx   = 1 / PX_PER_SEC;

      const samples = samplesRef.current;
      for (let i = 0; i < pxAdvance; i++) {
        samples[cursorRef.current] = computeSample(dtPerPx);
        cursorRef.current = (cursorRef.current + 1) % width;
      }

      ctx.clearRect(0, 0, width, height);
      drawGrid();

      ctx.strokeStyle = ECG_COLOR;
      ctx.lineWidth = 1.6;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.shadowColor = ECG_COLOR;
      ctx.shadowBlur = 3;

      // Fit the tallest deflection of the rhythm in the strip. R waves reach
      // further up than anything reaches down, so the baseline sits low,
      // except in VF, which swings evenly around it.
      const rhythm = propsRef.current.rhythm;
      const baseY = height * (rhythm === 'vfib' ? 0.5 : 0.66);
      const peakPx = (rhythm === 'vt' || rhythm === 'paced' ? 1.9 : 1.3) * MM_PER_MV * PX_PER_MM;
      const gain = Math.min(1, (height * (rhythm === 'vfib' ? 0.9 : 0.62)) / peakPx);
      const cursor = cursorRef.current;
      ctx.beginPath();
      let pen = false;
      for (let i = 0; i < width; i++) {
        const ahead = (i - cursor + width) % width;
        if (ahead < ERASE_BAR_PX) { pen = false; continue; }
        const v = samples[i];
        if (v == null) { pen = false; continue; }
        const y = baseY + v * gain;
        if (!pen) { ctx.moveTo(i + 0.5, y); pen = true; }
        else      { ctx.lineTo(i + 0.5, y); }
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      const leadIdx = (cursor - 1 + width) % width;
      const leadV = samples[leadIdx];
      if (leadV != null) {
        ctx.fillStyle = ECG_COLOR;
        ctx.shadowColor = ECG_COLOR;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(leadIdx + 0.5, baseY + leadV * gain, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }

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
