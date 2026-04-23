import React, { useEffect, useRef } from 'react';

interface SpO2CanvasProps {
  spo2: number;
  hr: number;
  isApneic: boolean;
  width?: number;
  height?: number;
}

const SPO2_COLOR = '#00FFFF';
const GRID_COLOR = 'rgba(0,255,255,0.07)';

export default function SpO2Canvas({ spo2, hr, isApneic, width = 600, height = 70 }: SpO2CanvasProps) {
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

      if (isApneic && spo2 < 70) {
        ctx.strokeStyle = SPO2_COLOR;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, height / 2);
        ctx.lineTo(width, height / 2);
        ctx.stroke();
        return;
      }

      // Amplitude scales with SpO2 and perfusion
      const amplitude = Math.max(5, (spo2 / 100) * (height * 0.42));
      const baseY = height * 0.65;

      // Beat period
      const period = Math.max(25, (60 / Math.max(hr, 1)) * width * 0.16);

      ctx.strokeStyle = SPO2_COLOR;
      ctx.lineWidth = 2.5;
      ctx.shadowColor = SPO2_COLOR;
      ctx.shadowBlur = 4;

      ctx.beginPath();
      let started = false;

      for (let x = 0; x < width; x++) {
        const pos = ((x + phaseRef.current) % period) / period;
        let y = baseY;

        // Plethysmograph shape: rapid systolic upstroke, dicrotic notch, gradual diastolic descent
        if (pos < 0.15) {
          // Systolic upstroke
          const t = pos / 0.15;
          y = baseY - Math.sin(t * Math.PI * 0.5) * amplitude * 2;
        } else if (pos < 0.25) {
          // Systolic peak to dicrotic notch
          const t = (pos - 0.15) / 0.1;
          y = baseY - amplitude * 2 * (1 - t * 0.4);
        } else if (pos < 0.3) {
          // Dicrotic notch
          const t = (pos - 0.25) / 0.05;
          y = baseY - amplitude * 2 * 0.6 + Math.sin(t * Math.PI) * amplitude * 0.3;
        } else if (pos < 0.55) {
          // Diastolic descent
          const t = (pos - 0.3) / 0.25;
          y = baseY - amplitude * 2 * 0.6 * (1 - t);
        } else {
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
      ctx.shadowBlur = 0;

      phaseRef.current = (phaseRef.current + (hr > 100 ? 3 : 2)) % (width * 2);
      animRef.current = requestAnimationFrame(draw);
    };

    animRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animRef.current);
  }, [spo2, hr, isApneic, width, height]);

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
