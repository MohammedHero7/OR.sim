import { useEffect, useRef } from 'react';

/* =====================================================================
 *  EtCO2Canvas — clinically-accurate capnogram synthesis
 *
 *  Synthesis: Abid et al. double-exponential expiratory model
 *    p_D(t) = p_A · ( 1 − e^(−α) · e^(α · e^(−t/τ)) )
 *      p_A : alveolar PCO₂ (mmHg)         ← physiology
 *      α   : V_T / V_D  (inverse dead-space fraction)
 *      τ   : pulmonary time constant (s)  = R · C
 *    Reference: Abid A. et al., "Model-based estimation of respiratory
 *               parameters from capnography…", IEEE TBME 64(12):2957-
 *               2967, 2017.  Equation reproduced in Wikipedia
 *               "Capnography".
 *    Phase nomenclature: Bhavani-Shankar K., Philip J.H.,
 *               Anesth Analg 91(4):973-977, 2000.
 *
 *  Pathology overrides on the same generator:
 *    Bronchospasm / COPD  → τ ↑, α ↓  → shark-fin (Yaron 1996)
 *    Curare cleft         → narrow negative Gaussian in Phase III
 *    Cardiogenic oscillations → HR-locked sine on late plateau
 *    Rebreathing          → lifted inspiratory baseline
 *    Esophageal intubation → p_A = 0  (flat baseline)
 *    Disconnection        → freezes then flattens to 0
 *    Hyper-/hypoventilation → driven by parent via etco2 + rr
 *
 *  Rendering: Sweep-cursor with ≈3 mm erase bar, 12.5 mm/s (CO₂ standard).
 *             IEC 60601-1-8 color: yellow for EtCO₂.
 * ===================================================================== */

interface EtCO2CanvasProps {
  etco2: number;
  rr: number;
  isApneic: boolean;
  isIntubated: boolean;
  isMasked: boolean;
  isBronchospasm?: boolean;
  /** Optional pathology selector (overrides isBronchospasm if set). */
  pathology?:
    | 'normal'
    | 'bronchospasm'
    | 'curare_cleft'
    | 'cardiogenic_osc'
    | 'rebreathing'
    | 'esophageal'
    | 'disconnection';
  /** Heart rate, used for cardiogenic oscillations. */
  hr?: number;
  width?: number;
  height?: number;
}

const COLOR = '#FFE14D';
const GRID  = 'rgba(255,235,59,0.07)';

const PX_PER_MM    = 4;
const SWEEP_MM_S   = 12.5;                        // CO₂ standard
const PX_PER_SEC   = SWEEP_MM_S * PX_PER_MM;      // 50 px/s
const ERASE_BAR_PX = 3 * PX_PER_MM;

/** Canvas mmHg scale max. */
const CO2_MAX_MMHG = 60;

function hashNoise(t: number, amp: number): number {
  const h = Math.sin(t * 317.3 + 53.1) * 67891.2;
  return (h - Math.floor(h) - 0.5) * 2 * amp;
}

/** Abid 2017 capnogram expiratory phase. tExp ≥ 0, seconds since exhalation start. */
function abidExpiratory(tExp: number, pA: number, alpha: number, tau: number): number {
  // p_D(t) = pA · ( 1 − e^(−α) · e^(α · e^(−t/τ)) )
  const inner = alpha * Math.exp(-tExp / tau);
  return pA * (1 - Math.exp(-alpha) * Math.exp(inner));
}

interface PathologyParams {
  alpha: number;
  tau: number;
  baselineLift: number;           // mmHg added to inspiratory baseline
  curareDepthFrac: number;        // fraction of pA dropped at cleft
  cardiogenicMmHg: number;        // mmHg of HR-locked sine on plateau
  flat: boolean;                  // force zero (esophageal / disconnect)
}

function pathologyParams(
  pathology: NonNullable<EtCO2CanvasProps['pathology']>,
  bronchoLegacy: boolean,
): PathologyParams {
  const effective = bronchoLegacy && pathology === 'normal'
    ? 'bronchospasm'
    : pathology;

  switch (effective) {
    case 'bronchospasm':
      // Shark-fin: large τ, low α
      return { alpha: 1.6, tau: 2.8, baselineLift: 0,
               curareDepthFrac: 0, cardiogenicMmHg: 0, flat: false };
    case 'curare_cleft':
      return { alpha: 3.0, tau: 0.7, baselineLift: 0,
               curareDepthFrac: 0.30, cardiogenicMmHg: 0, flat: false };
    case 'cardiogenic_osc':
      return { alpha: 3.0, tau: 0.7, baselineLift: 0,
               curareDepthFrac: 0, cardiogenicMmHg: 3.5, flat: false };
    case 'rebreathing':
      return { alpha: 3.0, tau: 0.7, baselineLift: 7,
               curareDepthFrac: 0, cardiogenicMmHg: 0, flat: false };
    case 'esophageal':
    case 'disconnection':
      return { alpha: 3.0, tau: 0.7, baselineLift: 0,
               curareDepthFrac: 0, cardiogenicMmHg: 0, flat: true };
    case 'normal':
    default:
      return { alpha: 3.3, tau: 0.65, baselineLift: 0,
               curareDepthFrac: 0, cardiogenicMmHg: 0, flat: false };
  }
}

export default function EtCO2Canvas({
  etco2, rr, isApneic, isIntubated, isMasked,
  isBronchospasm = false, pathology = 'normal',
  hr = 70, width = 600, height = 70,
}: EtCO2CanvasProps) {
  const canvasRef    = useRef<HTMLCanvasElement>(null);
  const samplesRef   = useRef<Array<number | null>>([]);
  const cursorRef    = useRef(0);
  const tSimRef      = useRef(0);
  const breathRef    = useRef(0);             // 0..1 within current breath cycle
  const animRef      = useRef(0);
  const lastFrameRef = useRef(0);

  const propsRef = useRef({ etco2, rr, isApneic, isIntubated, isMasked,
                            isBronchospasm, pathology, hr });
  propsRef.current = { etco2, rr, isApneic, isIntubated, isMasked,
                       isBronchospasm, pathology, hr };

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

      const ph = pathologyParams(p.pathology, p.isBronchospasm);

      // Apnea / no ventilation / disconnect / esophageal → flat baseline + noise
      const noVentilation =
        ph.flat ||
        p.pathology === 'esophageal' ||
        p.pathology === 'disconnection' ||
        (p.isApneic && !p.isIntubated && !p.isMasked) ||
        p.etco2 <= 0;

      if (noVentilation) {
        // tiny baseline noise only
        return hashNoise(t * 40, 0.4);
      }

      // Effective alveolar pCO2 (mmHg) — clamp to non-negative
      const pA = Math.max(0, p.etco2);

      // Breath phase
      const period = 60 / Math.max(p.rr, 4);
      breathRef.current += dt / period;
      if (breathRef.current >= 1) breathRef.current -= 1;
      const x = breathRef.current;

      // I:E ratio 1:2 by default → inspiration first 1/3, expiration last 2/3
      // (Visually: capnogram displays expiration as the upstroke first; we
      //  use insp 0..0.30, exp 0.30..1.0 to match Phase 0/I/II/III ordering.)
      const tInspEnd = 0.30;
      let mmHg: number;

      if (x < tInspEnd) {
        // Phase 0 — inspiration: rapid fall to baseline (already low)
        const tIn = (x / tInspEnd) * period * tInspEnd;
        const tauIn = 0.10;
        // Exponential decay from last-expired down to baselineLift
        mmHg = ph.baselineLift +
               (pA - ph.baselineLift) * Math.exp(-tIn / tauIn) * 0.05;
      } else {
        // Phases I → III — expiration: Abid double-exponential
        const tExp = (x - tInspEnd) * period;
        mmHg = ph.baselineLift +
               abidExpiratory(tExp, pA - ph.baselineLift, ph.alpha, ph.tau);

        // Curare cleft: subtract Gaussian centred at ~70% through expiration
        if (ph.curareDepthFrac > 0) {
          const expFrac = (x - tInspEnd) / (1 - tInspEnd);
          const cleft =
            ph.curareDepthFrac * pA *
            Math.exp(-Math.pow((expFrac - 0.70) / 0.06, 2));
          mmHg -= cleft;
        }

        // Cardiogenic oscillations: HR-locked sine on the plateau
        if (ph.cardiogenicMmHg > 0) {
          const expFrac = (x - tInspEnd) / (1 - tInspEnd);
          // Only on late plateau (>60% expiration)
          if (expFrac > 0.55) {
            const fade = Math.min(1, (expFrac - 0.55) / 0.20);
            mmHg += fade * ph.cardiogenicMmHg *
                    Math.sin(2 * Math.PI * (p.hr / 60) * t);
          }
        }
      }

      // Tiny sensor noise
      mmHg += hashNoise(t * 4, 0.25);

      // Convert mmHg → pixel offset upward from baseline at canvas bottom
      const yUp = (mmHg / CO2_MAX_MMHG) * (height * 0.85);
      return -yUp;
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

      const baseY = height - 4;
      const cursor = cursorRef.current;

      ctx.strokeStyle = COLOR;
      ctx.lineWidth = 2.0;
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
