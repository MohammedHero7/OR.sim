import { RefObject, useEffect, useState } from 'react';
import { useSim } from '../../context/SimulationContext';
import { AlarmSource, activeAlarms } from '../../engine/alarms';

/** Phones and tablets: once the monitor scrolls away, the vitals stay pinned to
 *  the top, so a drug is never given without seeing its effect. */
export default function VitalsStrip({ monitorRef }: { monitorRef: RefObject<HTMLElement> }) {
  const [monitorGone, setMonitorGone] = useState(false);
  useEffect(() => {
    if (!monitorRef.current) return;
    const io = new IntersectionObserver(([e]) => setMonitorGone(e.intersectionRatio < 0.75), { threshold: 0.75 });
    io.observe(monitorRef.current);
    return () => io.disconnect();
  }, [monitorRef]);

  const { patientState: s, alarmLimits, isRunning } = useSim();
  const alarms = isRunning ? activeAlarms(s, alarmLimits) : [];
  const cls = (color: string, ...sources: AlarmSource[]) => {
    const p = alarms.find((a) => sources.includes(a.source))?.priority;
    return p === 'high' ? 'alarm-high' : p === 'medium' ? 'alarm-medium' : color;
  };
  const items = [
    { label: 'HR', value: s.hr ? Math.round(s.hr) : '--', cls: cls('text-ecg', 'hr', 'rhythm') },
    { label: 'BP', value: s.bpSys > 0 ? `${Math.round(s.bpSys)}/${Math.round(s.bpDia)}` : '--', cls: cls('text-art', 'bp') },
    { label: 'SpO₂', value: Math.round(s.spo2), cls: cls('text-pleth', 'spo2') },
    { label: 'EtCO₂', value: Math.round(s.etco2), cls: cls('text-capno', 'etco2') },
  ];
  if (!monitorGone) return null;
  return (
    <div className="sticky top-0 z-20 h-0 lg:hidden" aria-hidden="true">
      <div className="grid grid-cols-[1fr_1.4fr_1fr_1fr] bg-screen shadow-md">
        {items.map((i) => (
          <div key={i.label} className={`flex flex-col items-center py-1 ${i.cls}`}>
            <span className="text-[11px] leading-3 opacity-80">{i.label}</span>
            <span className="font-monitor text-xl leading-6">{i.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
