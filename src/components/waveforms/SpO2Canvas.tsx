import { useEffect, useRef } from 'react';

/* =====================================================================
 *  SpO2Canvas — clinically-accurate plethysmograph (PPG)
 *
 *  Synthesis: two-Gaussian PPG model
 *    Reference: Wang, Tang et al., "Synthetic photoplethysmogram
 *               generation using two Gaussian functions",
 *               Scientific Reports 10:13093, 2020.
 *               https://doi.org/10.1038/s41598-020-69076-x
 *    Background: Charlton P.H., "Photoplethysmography Signal
 *               Processing and Synthesis" (peterhcharlton.github.io).
 *    Low-perfusion behaviour: Renesas OB1203 algorithm note;
 *               at PI < 0.3 noise dominates and amplitude collapses.
 *
 *  Rendering: Sweep-cursor with ≈3 mm erase bar, 25 mm/s.
 *             IEC 60601-1-8 color: cyan for SpO2.
 *
 *  Physiology → parameter map:
 *    SpO2 (display number only — no direct waveform impact above 80%)
 *    PI / perfusion → overall a1, a2 amplitude
 *    Vascular tone (SVR, vasopressors) → θ2-θ1 and a2 depth (notch sharpness)
 *    HR → beat rate
 *    Respiration → optional envelope modulation (PPV-like)
 * ===================================================================== */

interface SpO2CanvasProps {
  spo2: number;
  hr: number;
  isApneic: boolean;
  /** Perfusion index 0.02–10. Undefined → derived from spo2. */
  pi?: number;
  /** Respiratory rate for envelope modulation (default 14). */
  rr?: number;
  /** Pulsus paradoxus / hypovolemia envelope depth, 0–1. */
  ppvDepth?: number;
  /** 'normal' | 'vasoconstricted' | 'vasodilated' | 'lowPerfusion' | 'motion' */
  morphology?: 'normal' | 'vasoconstricted' | 'vasodilated' | 'lowPerfusion' | 'motion';
  width?: number;
  height?: number;
}

const COLOR     = '#35D5F5';
const GRID      = 'rgba(0,229,255,0.07)';

const PX_PER_MM    = 4;
const SWEEP_MM_S   = 25;
const PX_PER_SEC   = SWEEP_MM_S * PX_PER_MM;
const ERASE_BAR_PX = 3 * PX_PER_MM;

/** Two-Gaussian PPG (Wang/Tang 2020).
 *   x ∈ [0,1] within one cardiac cycle.
 *   p.a1,t1,b1 = systolic Gaussian; p.a2,t2,b2 = diastolic Gaussian.
 */
function ppg(
  x: number,
  a1: number, t1: number, b1: number,
  a2: number, t2: number, b2: number,
): number {
  const e1 = Math.exp(-Math.pow((x - t1) / b1, 2));
  const e2 = Math.exp(-Math.pow((x - t2) / b2, 2));
  return a1 * e1 + a2 * e2;
}

function hashNoise(t: number, amp: number): number {
  const h = Math.sin(t * 437.1 + 91.3) * 83472.3;
  return (h - Math.floor(h) - 0.5) * 2 * amp;
}

/** Map physiology / morphology preset → two-Gaussian parameters. */
function ppgParams(morph: NonNullable<SpO2CanvasProps['morphology']>) {
  switch (morph) {
    case 'vasoconstricted':
      // Phenylephrine / hypothermia / hypovolemia: sharp, late, deep notch
      return { a1: 1.0, t1: 0.18, b1: 0.075,
               a2: 0.55, t2: 0.42, b2: 0.11 };
    case 'vasodilated':
      // Propofol / sepsis / nitroprusside: notch flattened
      return { a1: 1.0, t1: 0.21, b1: 0.10,
               a2: 0.18, t2: 0.50, b2: 0.20 };
    case 'lowPerfusion':
      return { a1: 1.0, t1: 0.20, b1: 0.09,
               a2: 0.32, t2: 0.42, b2: 0.14 };
    case 'motion':
      return { a1: 1.0, t1: 0.20, b1: 0.09,
               a2: 0.32, t2: 0.42, b2: 0.14 };
    case 'normal':
    default:
      // Healthy adult — clear dicrotic notch ≈30-35% into cycle
      return { a1: 1.0, t1: 0.20, b1: 0.085,
               a2: 0.38, t2: 0.42, b2: 0.13 };
  }
}

export default function SpO2Canvas({
  spo2, hr, isApneic, pi, rr = 14, ppvDepth = 0,
  morphology = 'normal', width = 600, height = 70,
}: SpO2CanvasProps) {
  const canvasRef    = useRef<HTMLCanvasElement>(null);
  const samplesRef   = useRef<Array<number | null>>([]);
  const cursorRef    = useRef(0);
  const tSimRef      = useRef(0);
  const phaseRef     = useRef(0);  // 0..1 within current beat
  const animRef      = useRef(0);
  const lastFrameRef = useRef(0);

  const propsRef = useRef({ spo2, hr, isApneic, pi, rr, ppvDepth, morphology });
  propsRef.current = { spo2, hr, isApneic, pi, rr, ppvDepth, morphology };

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

      // No pulse / no perfusion → noise floor only.  Apnea alone does NOT
      // flatten the pleth — the heart is still ejecting blood.
      if (p.spo2 <= 0 || p.hr <= 20) {
        return hashNoise(t * 60, 0.6);
      }

      // Effective perfusion index
      // Derive from SpO2: below 85% PI typically collapses;
      // morphology preset can force lowPerfusion.
      const piEff = p.pi !== undefined
        ? p.pi
        : (p.morphology === 'lowPerfusion'
          ? 0.2
          : Math.max(0.4, Math.min(2.0, (p.spo2 - 60) / 30)));

      // Amplitude in pixels: scaled by perfusion
      const ampBase = height * 0.45;
      let amp = ampBase * Math.min(1, piEff / 1.5);
      // Floor amplitude — low-perfusion shows as flattened oscillation
      amp = Math.max(amp, 3);

      // Respiratory envelope (PPV / pulsus paradoxus)
      const fResp = Math.max(p.rr, 4) / 60;
      const envDepth =
        p.morphology === 'normal' ? Math.min(0.05, p.ppvDepth) : p.ppvDepth;
      const env = 1 - envDepth * Math.max(0, Math.sin(2 * Math.PI * fResp * t));
      amp *= env;

      // Beat phase advance
      const period = 60 / Math.max(p.hr, 30);
      phaseRef.current += dt / period;
      if (phaseRef.current >= 1) phaseRef.current -= 1;
      const x = phaseRef.current;

      // Two-Gaussian PPG synthesis
      const params = ppgParams(p.morphology);
      const v = ppg(x,
        params.a1, params.t1, params.b1,
        params.a2, params.t2, params.b2);

      // Baseline at v=0; peak ≈ a1=1.0
      // Convert to pixel offset (positive value = drawn upward)
      let yPx = -v * amp;

      // Motion artifact: 1–3 Hz random walk
      if (p.morphology === 'motion') {
        yPx += Math.sin(t * 2 * Math.PI * 1.4) * amp * 0.35;
        yPx += hashNoise(t * 6, amp * 0.18);
      }

      // Tiny sensor noise scaled inversely to perfusion
      const sensorNoise = hashNoise(t * 8, Math.max(0.2, 1.2 / Math.max(piEff, 0.2) * 0.15));
      yPx += sensorNoise;

      return yPx;
    };

    const drawGrid = () => {
      ctx.strokeStyle = GRID;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= width; x += PX_PER_MM * 5) {
        ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, height);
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

      // baseline lower in canvas (pleth draws upward)
      const baseY = height * 0.78;
      const cursor = cursorRef.current;

      // Soft fill under the line for monitor-like look
      ctx.fillStyle = 'rgba(0,229,255,0.07)';
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < width; i++) {
        const ahead = (i - cursor + width) % width;
        if (ahead < ERASE_BAR_PX) { started = false; continue; }
        const v = samples[i];
        if (v == null) { started = false; continue; }
        const y = baseY + v;
        if (!started) {
          ctx.moveTo(i + 0.5, baseY);
          ctx.lineTo(i + 0.5, y);
          started = true;
        } else {
          ctx.lineTo(i + 0.5, y);
        }
      }
      if (started) {
        // Close to baseline
        ctx.lineTo(width, baseY);
        ctx.lineTo(0, baseY);
        ctx.closePath();
        ctx.fill();
      }

      // Trace
      ctx.strokeStyle = COLOR;
      ctx.lineWidth = 1.8;
      ctx.lineJoin = 'round';
      ctx.lineCap  = 'round';
      ctx.shadowColor = COLOR;
      ctx.shadowBlur = 4;
      ctx.beginPath();
      let pen = false;
      for (let i = 0; i < width; i++) {
        const ahead = (i - cursor + width) % width;
        if (ahead < ERASE_BAR_PX) { pen = false; continue; }
        const v = samples[i];
        if (v == null) { pen = false; continue; }
        const y = baseY + v;
        if (!pen) { ctx.moveTo(i + 0.5, y); pen = true; }
        else      { ctx.lineTo(i + 0.5, y); }
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Leading dot
      const leadIdx = (cursor - 1 + width) % width;
      const leadV = samples[leadIdx];
      if (leadV != null) {
        ctx.fillStyle = COLOR;
        ctx.shadowColor = COLOR;
        ctx.shadowBlur = 6;
        ctx.beginPath();
        ctx.arc(leadIdx + 0.5, baseY + leadV, 2, 0, Math.PI * 2);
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
