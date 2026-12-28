import { useEffect, useRef } from 'react';

/* =====================================================================
 *  ABPCanvas — clinically-accurate invasive arterial blood pressure
 *
 *  Synthesis: 3-element Windkessel diastolic decay  +  two-Gaussian
 *             (forward + reflected) systolic wave.
 *    Reference: Westerhof N. et al., "The arterial Windkessel",
 *               Med Biol Eng Comput 47:131-141, 2009.
 *               https://doi.org/10.1007/s11517-008-0359-2
 *    Forward + reflected wave decomposition:
 *               Charlton P.H. et al., "Modeling arterial pulse waves
 *               in healthy aging" + 2023 aortic stenosis virtual-cohort
 *               study (arXiv:2509.01915).
 *
 *  Pathology overrides on the same generator:
 *    Aortic stenosis    → wider forward Gaussian, late notch (parvus et tardus)
 *    Aortic regurgitation → short R₂·C decay (water-hammer / Corrigan)
 *    Damped art line    → low-pass filter of output (loss of notch)
 *    Hypovolemia        → respiratory amplitude modulation (PPV / SVV >13%)
 *    Pulsus paradoxus   → exaggerated respiratory variation (>10 mmHg)
 *
 *  Rendering: Sweep-cursor with ≈3 mm erase bar, 25 mm/s.
 *             IEC 60601-1-8 color: red for invasive arterial pressure.
 * ===================================================================== */

interface ABPCanvasProps {
  bpSys: number;
  bpDia: number;
  hr: number;
  rr?: number;                                       // for PPV envelope
  pathology?:
    | 'normal'
    | 'aortic_stenosis'
    | 'aortic_regurg'
    | 'damped'
    | 'hypovolemia'
    | 'pulsus_paradoxus';
  /** mmHg respiratory swing depth (overrides preset). */
  ppvMmHg?: number;
  width?: number;
  height?: number;
}

const COLOR = '#FF6B6B';
const GRID  = 'rgba(255,82,82,0.07)';

const PX_PER_MM    = 4;
const SWEEP_MM_S   = 25;
const PX_PER_SEC   = SWEEP_MM_S * PX_PER_MM;
const ERASE_BAR_PX = 3 * PX_PER_MM;

/** Pressure scale max (mmHg) for canvas y-mapping. */
const P_MAX_MMHG = 220;

function hashNoise(t: number, amp: number): number {
  const h = Math.sin(t * 631.1 + 17.7) * 54231.7;
  return (h - Math.floor(h) - 0.5) * 2 * amp;
}

/** Pathology → synthesis parameter overrides. */
function pathologyParams(p: NonNullable<ABPCanvasProps['pathology']>) {
  /*  fwdT  / fwdW : centre and width of forward (ejection) Gaussian (in beat-fraction)
   *  reflT / reflW / reflAmp : reflected wave
   *  notchT       : dicrotic notch onset (beat-fraction)
   *  rcFrac       : R₂·C decay time constant (s) at HR=60
   *  ampScale     : pulse-pressure scaling
   *  notchDepth   : depth of dicrotic notch as fraction of PP
   *  lpfHz        : low-pass cutoff (Hz); 0 = no filtering            */
  switch (p) {
    case 'aortic_stenosis':
      return { fwdT: 0.18, fwdW: 0.13,
               reflT: 0.34, reflW: 0.10, reflAmp: 0.10,
               notchT: 0.42, rcFrac: 0.45, ampScale: 0.55,
               notchDepth: 0.04, lpfHz: 0 };
    case 'aortic_regurg':
      // Wide pulse pressure handled by parent (bpSys-bpDia); rapid run-off.
      return { fwdT: 0.10, fwdW: 0.07,
               reflT: 0.30, reflW: 0.10, reflAmp: 0.35,
               notchT: 0.22, rcFrac: 0.17, ampScale: 1.15,
               notchDepth: 0.02, lpfHz: 0 };
    case 'damped':
      return { fwdT: 0.13, fwdW: 0.10,
               reflT: 0.30, reflW: 0.14, reflAmp: 0.15,
               notchT: 0.28, rcFrac: 0.45, ampScale: 0.85,
               notchDepth: 0.00, lpfHz: 2.5 };
    case 'hypovolemia':
    case 'pulsus_paradoxus':
    case 'normal':
    default:
      return { fwdT: 0.11, fwdW: 0.075,
               reflT: 0.27, reflW: 0.085, reflAmp: 0.22,
               notchT: 0.30, rcFrac: 0.40, ampScale: 1.0,
               notchDepth: 0.06, lpfHz: 0 };
  }
}

export default function ABPCanvas({
  bpSys, bpDia, hr, rr = 14, pathology = 'normal',
  ppvMmHg, width = 600, height = 60,
}: ABPCanvasProps) {
  const canvasRef    = useRef<HTMLCanvasElement>(null);
  const samplesRef   = useRef<Array<number | null>>([]);
  const cursorRef    = useRef(0);
  const tSimRef      = useRef(0);
  const phaseRef     = useRef(0);
  const lpfRef       = useRef(0);              // 1st-order LPF state
  const animRef      = useRef(0);
  const lastFrameRef = useRef(0);

  const propsRef = useRef({ bpSys, bpDia, hr, rr, pathology, ppvMmHg });
  propsRef.current = { bpSys, bpDia, hr, rr, pathology, ppvMmHg };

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

      if (p.bpSys <= 0 || p.bpDia <= 0 || p.hr <= 0) {
        // No perfusion — flat line at mean ≈ dia (or 0)
        return 0;
      }

      const ph = pathologyParams(p.pathology);

      // Respiratory swing in mmHg
      const fResp = Math.max(p.rr, 4) / 60;
      const baseSwing =
        p.ppvMmHg !== undefined
          ? p.ppvMmHg
          : p.pathology === 'pulsus_paradoxus'
            ? 22
            : p.pathology === 'hypovolemia'
              ? 14
              : 2;
      const swing = baseSwing * Math.sin(2 * Math.PI * fResp * t);

      // Pressure targets, with swing applied to BOTH peak & nadir (most realistic)
      const sysT = p.bpSys - swing * 0.55;
      const diaT = p.bpDia - swing * 0.45;
      const ppT = Math.max(8, (sysT - diaT) * ph.ampScale);

      // Beat phase
      const period = 60 / Math.max(p.hr, 30);
      phaseRef.current += dt / period;
      if (phaseRef.current >= 1) phaseRef.current -= 1;
      const x = phaseRef.current;

      // ------------------------------------------------------------
      // Build pressure waveform (mmHg)
      //   P(t) = Pdia
      //        + forward Gaussian (ejection)
      //        + reflected Gaussian (later peak)
      //        + Windkessel diastolic decay after the dicrotic notch
      // ------------------------------------------------------------
      const fwd  = ppT * Math.exp(-Math.pow((x - ph.fwdT) / ph.fwdW, 2));
      const refl = ppT * ph.reflAmp *
                   Math.exp(-Math.pow((x - ph.reflT) / ph.reflW, 2));

      let pmmHg: number;
      if (x < ph.notchT) {
        pmmHg = diaT + fwd + refl;
      } else {
        // Pressure at notch onset
        const fwdAtNotch  = ppT * Math.exp(-Math.pow((ph.notchT - ph.fwdT) / ph.fwdW, 2));
        const reflAtNotch = ppT * ph.reflAmp *
                            Math.exp(-Math.pow((ph.notchT - ph.reflT) / ph.reflW, 2));
        const pNotch = diaT + fwdAtNotch + reflAtNotch - ppT * ph.notchDepth;
        // Time since notch (in seconds, HR-scaled by rcFrac ∝ R₂C)
        const tSince = (x - ph.notchT) * period;
        const tau = ph.rcFrac;
        pmmHg = diaT + (pNotch - diaT) * Math.exp(-tSince / tau);
      }

      // Tiny catheter noise
      pmmHg += hashNoise(t * 4, 0.6);

      // Optional 1st-order LPF for damped art-line
      if (ph.lpfHz > 0) {
        const alpha = (2 * Math.PI * ph.lpfHz * dt) /
                      (2 * Math.PI * ph.lpfHz * dt + 1);
        lpfRef.current = lpfRef.current + alpha * (pmmHg - lpfRef.current);
        pmmHg = lpfRef.current;
      } else {
        lpfRef.current = pmmHg;
      }

      // ------------------------------------------------------------
      // Convert mmHg → pixels.  Canvas y=0 is top; bottom = height.
      // Baseline (0 mmHg) sits near the bottom; pressure rises upward.
      // We use a fixed 0..P_MAX scale so a 120/80 wave looks the same
      // whether 90/60 or 180/110 fills the screen vertically.
      // ------------------------------------------------------------
      const yFromBottom = (pmmHg / P_MAX_MMHG) * (height * 0.92);
      // Return offset relative to canvas BOTTOM (positive = up)
      // We'll let render add baseY = height.
      return -yFromBottom;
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
      const dtPerPx = 1 / PX_PER_SEC;

      const samples = samplesRef.current;
      for (let i = 0; i < pxAdvance; i++) {
        samples[cursorRef.current] = computeSample(dtPerPx);
        cursorRef.current = (cursorRef.current + 1) % width;
      }

      ctx.clearRect(0, 0, width, height);
      drawGrid();

      const baseY = height;       // baseline at canvas bottom
      const cursor = cursorRef.current;

      // Subtle fill
      ctx.fillStyle = 'rgba(255,82,82,0.05)';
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
        ctx.lineTo(width, baseY);
        ctx.lineTo(0, baseY);
        ctx.closePath();
        ctx.fill();
      }

      // Trace
      ctx.strokeStyle = COLOR;
      ctx.lineWidth = 1.8;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.shadowColor = COLOR;
      ctx.shadowBlur = 3;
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
        ctx.shadowBlur = 5;
        ctx.beginPath();
        ctx.arc(leadIdx + 0.5, baseY + leadV, 1.8, 0, Math.PI * 2);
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
