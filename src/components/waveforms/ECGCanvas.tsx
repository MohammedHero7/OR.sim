import React, { useEffect, useRef } from 'react';
import { RhythmType } from '../../types';

interface ECGCanvasProps {
  hr: number;
  rhythm: RhythmType;
  stSegment: number;
  width?: number;
  height?: number;
}

const ECG_COLOR = '#00FF00';
const GRID_COLOR = 'rgba(0,255,0,0.08)';

function generateECGWaveform(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  hr: number,
  rhythm: RhythmType,
  stSegment: number,
  phase: number
) {
  ctx.clearRect(0, 0, width, height);

  // Draw grid
  ctx.strokeStyle = GRID_COLOR;
  ctx.lineWidth = 1;
  for (let x = 0; x < width; x += 20) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
  }
  for (let y = 0; y < height; y += 20) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
  }

  if (rhythm === 'asystole') {
    ctx.strokeStyle = ECG_COLOR;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, height / 2);
    ctx.lineTo(width, height / 2);
    ctx.stroke();
    return;
  }

  if (rhythm === 'vfib') {
    ctx.strokeStyle = ECG_COLOR;
    ctx.lineWidth = 2;
    ctx.beginPath();
    const baseY = height / 2;
    for (let x = 0; x < width; x++) {
      const t = (x + phase * 3) * 0.08;
      const y = baseY + Math.sin(t * 3.7 + Math.sin(t * 1.3) * 2) * 20 * (0.5 + Math.random() * 0.5);
      x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
    return;
  }

  if (rhythm === 'vt') {
    ctx.strokeStyle = ECG_COLOR;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    const baseY = height / 2;
    const period = Math.max(60, 300 - hr * 1.5);
    for (let x = 0; x < width; x++) {
      const pos = ((x + phase * 2) % period) / period;
      let y = baseY;
      if (pos < 0.15) y = baseY + 5;
      else if (pos < 0.25) y = baseY - 35;
      else if (pos < 0.4) y = baseY + 20;
      else if (pos < 0.55) y = baseY + 10;
      else y = baseY;
      x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
    return;
  }

  ctx.strokeStyle = ECG_COLOR;
  ctx.lineWidth = 2;

  const beatPeriod = Math.max(30, (60 / Math.max(hr, 1)) * width * 0.18);
  const baseY = height / 2 + 5;
  const stShift = stSegment * 2;

  ctx.beginPath();
  let started = false;

  for (let x = 0; x < width; x++) {
    const pos = ((x + phase) % beatPeriod) / beatPeriod;
    let y = baseY;

    // P wave (0.05-0.15)
    if (pos > 0.05 && pos < 0.15) {
      const t = (pos - 0.05) / 0.1;
      y = baseY - Math.sin(t * Math.PI) * 6;
    }
    // PR segment (0.15-0.2)
    else if (pos >= 0.15 && pos < 0.2) {
      y = baseY;
    }
    // Q wave (0.2-0.23)
    else if (pos >= 0.2 && pos < 0.23) {
      const t = (pos - 0.2) / 0.03;
      y = baseY + t * 8;
    }
    // R wave (0.23-0.3)
    else if (pos >= 0.23 && pos < 0.3) {
      const t = (pos - 0.23) / 0.07;
      const rHeight = rhythm === 'bradycardia' ? 38 : rhythm === 'tachycardia' ? 28 : 35;
      y = baseY + 8 - Math.sin(t * Math.PI) * rHeight;
    }
    // S wave (0.3-0.35)
    else if (pos >= 0.3 && pos < 0.35) {
      const t = (pos - 0.3) / 0.05;
      y = baseY + Math.sin(t * Math.PI) * 10;
    }
    // ST segment (0.35-0.5) - elevated in MI
    else if (pos >= 0.35 && pos < 0.5) {
      y = baseY - stShift;
    }
    // T wave (0.5-0.65)
    else if (pos >= 0.5 && pos < 0.65) {
      const t = (pos - 0.5) / 0.15;
      const tAmplitude = rhythm === 'peaked_t' ? 20 : 10;
      y = baseY - stShift - Math.sin(t * Math.PI) * tAmplitude;
    }
    // Baseline (0.65-1.0)
    else {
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
}

export default function ECGCanvas({ hr, rhythm, stSegment, width = 600, height = 80 }: ECGCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const phaseRef = useRef(0);
  const animRef = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const speed = rhythm === 'vfib' ? 4 : rhythm === 'tachycardia' || rhythm === 'svt' ? 3 : 2;

    const draw = () => {
      generateECGWaveform(ctx, width, height, hr, rhythm, stSegment, phaseRef.current);
      phaseRef.current = (phaseRef.current + speed) % (width * 2);
      animRef.current = requestAnimationFrame(draw);
    };

    animRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animRef.current);
  }, [hr, rhythm, stSegment, width, height]);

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
