import React, { useEffect, useRef } from 'react';

interface ABPCanvasProps {
  bpSys: number;
  bpDia: number;
  hr: number;
  width?: number;
  height?: number;
}

const ABP_COLOR = '#FF4444';
const GRID_COLOR = 'rgba(255,68,68,0.08)';

export default function ABPCanvas({ bpSys, bpDia, hr, width = 600, height = 70 }: ABPCanvasProps) {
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

      ctx.strokeStyle = GRID_COLOR;
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += 20) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
      }

      if (bpSys === 0) {
        ctx.strokeStyle = ABP_COLOR;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, height - 5);
        ctx.lineTo(width, height - 5);
        ctx.stroke();
        return;
      }

      const period = Math.max(25, (60 / Math.max(hr, 1)) * width * 0.16);
      // Normalize pressures to canvas
      const maxScale = 200;
      const diaFrac = bpDia / maxScale;
      const sysFrac = bpSys / maxScale;
      const diaY = height - diaFrac * height * 0.85;
      const sysY = height - sysFrac * height * 0.85;
      const amplitude = diaY - sysY;

      ctx.strokeStyle = ABP_COLOR;
      ctx.lineWidth = 2.5;
      ctx.shadowColor = ABP_COLOR;
      ctx.shadowBlur = 3;

      ctx.beginPath();
      let started = false;

      for (let x = 0; x < width; x++) {
        const pos = ((x + phaseRef.current) % period) / period;
        let y = diaY;

        // ABP waveform with dicrotic notch
        if (pos < 0.1) {
          // Systolic upstroke
          const t = pos / 0.1;
          y = diaY - Math.sin(t * Math.PI * 0.5) * amplitude * 1.9;
        } else if (pos < 0.18) {
          // Peak systole
          const t = (pos - 0.1) / 0.08;
          y = diaY - amplitude * 1.9 + t * amplitude * 0.25;
        } else if (pos < 0.28) {
          // Fall to dicrotic notch
          const t = (pos - 0.18) / 0.1;
          y = diaY - amplitude * 1.65 + t * amplitude * 0.8;
        } else if (pos < 0.35) {
          // Dicrotic notch
          const t = (pos - 0.28) / 0.07;
          y = diaY - amplitude * 0.85 - Math.sin(t * Math.PI) * amplitude * 0.2;
        } else if (pos < 0.65) {
          // Diastolic runoff
          const t = (pos - 0.35) / 0.3;
          y = diaY - amplitude * 0.85 * (1 - t * 0.8);
        } else {
          y = diaY;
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

      phaseRef.current = (phaseRef.current + 2) % (width * 2);
      animRef.current = requestAnimationFrame(draw);
    };

    animRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animRef.current);
  }, [bpSys, bpDia, hr, width, height]);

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
