import React, { useEffect, useRef } from 'react';

interface EtCO2CanvasProps {
  etco2: number;
  rr: number;
  isApneic: boolean;
  isIntubated: boolean;
  isMasked: boolean;
  width?: number;
  height?: number;
}

const ETCO2_COLOR = '#FFFF00';
const GRID_COLOR = 'rgba(255,255,0,0.07)';

export default function EtCO2Canvas({
  etco2,
  rr,
  isApneic,
  isIntubated,
  isMasked,
  width = 600,
  height = 70,
}: EtCO2CanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const phaseRef = useRef(0);
  const animRef = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = () => {
      ctx.clearRect(0, 0, width, height);

      // Grid
      ctx.strokeStyle = GRID_COLOR;
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += 20) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
      }

      // No waveform if apneic or not monitored
      if ((isApneic && !isIntubated && !isMasked) || etco2 === 0) {
        ctx.strokeStyle = ETCO2_COLOR;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, height - 5);
        ctx.lineTo(width, height - 5);
        ctx.stroke();
        return;
      }

      const baseY = height - 8;
      const amplitude = Math.max(5, (etco2 / 50) * (height * 0.7));
      // Breath period in pixels
      const breathPeriod = Math.max(30, (60 / Math.max(rr, 1)) * width * 0.15);

      ctx.strokeStyle = ETCO2_COLOR;
      ctx.lineWidth = 2.5;

      ctx.beginPath();
      let started = false;

      for (let x = 0; x < width; x++) {
        const pos = ((x + phaseRef.current) % breathPeriod) / breathPeriod;
        let y = baseY;

        // Capnography square wave:
        // Phase 0.0-0.08: Expiratory upstroke (sharp rise)
        // Phase 0.08-0.45: Alveolar plateau
        // Phase 0.45-0.5: End-tidal peak
        // Phase 0.5-0.58: Inspiratory downstroke (sharp fall)
        // Phase 0.58-1.0: Inspiratory baseline (flat at zero)

        if (pos < 0.08) {
          // Sharp expiratory upstroke
          const t = pos / 0.08;
          y = baseY - t * amplitude;
        } else if (pos < 0.48) {
          // Alveolar plateau with slight upward slope (alpha angle)
          const t = (pos - 0.08) / 0.4;
          y = baseY - amplitude - t * (amplitude * 0.06);
        } else if (pos < 0.56) {
          // Sharp inspiratory downstroke
          const t = (pos - 0.48) / 0.08;
          y = baseY - amplitude * 1.06 * (1 - t);
        } else {
          // Inspiratory baseline
          y = baseY;
        }

        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();

      phaseRef.current = (phaseRef.current + (rr > 20 ? 3 : 1.5)) % (width * 2);
      animRef.current = requestAnimationFrame(draw);
    };

    animRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animRef.current);
  }, [etco2, rr, isApneic, isIntubated, isMasked, width, height]);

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
