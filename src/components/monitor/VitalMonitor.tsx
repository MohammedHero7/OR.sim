import React, { useEffect, useRef, useState } from 'react';
import { Activity, Wind, Heart, Zap, Brain, Radio, Thermometer, Droplet, Gauge } from 'lucide-react';
import { useSim } from '../../context/SimulationContext';
import { getRhythmLabel } from '../../engine/physiologyEngine';
import LimitSetter from './LimitSetter';
import ECGCanvas from '../waveforms/ECGCanvas';
import SpO2Canvas from '../waveforms/SpO2Canvas';
import EtCO2Canvas from '../waveforms/EtCO2Canvas';
import ABPCanvas from '../waveforms/ABPCanvas';

interface ModuleSetup {
  abp: boolean;
  bis: boolean;
  tof: boolean;
  vent: boolean;
  temp: boolean;
  glucose: boolean;
}

function useContainerWidth(): [React.RefObject<HTMLDivElement>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(520);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

export default function VitalMonitor({ onShowCompletion }: { onShowCompletion?: () => void }) {
  const { 
    patientState, 
    nibpCycling, 
    cycleNIBP, 
    alarmLimits, 
    setAlarmLimits, 
    alarmPriority 
  } = useSim();
  const s = patientState;
  // VF / asystole / PEA produce no arterial pulse, so pleth and ABP go flat.
  const pulsatile = !s.isArrested && s.rhythm !== 'vfib' && s.rhythm !== 'asystole' && s.rhythm !== 'pea';

  // ── Waveform pathology, derived from the live patient state ──────────────
  const respRate = s.isVentilating ? s.ventRR : s.rr;
  // Hypovolaemia: low pressure + compensatory tachycardia + high SVR
  const hypovolemic = s.bpSys < 100 && s.hr > 100 && s.svr > 1300;
  const abpPathology: 'normal' | 'hypovolemia' | 'pulsus_paradoxus' =
    s.isBronchospasm ? 'pulsus_paradoxus' : hypovolemic ? 'hypovolemia' : 'normal';
  const plethMorphology: 'normal' | 'vasoconstricted' | 'vasodilated' | 'lowPerfusion' =
    s.map > 0 && s.map < 55 ? 'lowPerfusion'
    : s.svr > 1500 || s.pallor > 0.5 ? 'vasoconstricted'
    : s.svr < 700 || s.flushing > 0.5 ? 'vasodilated'
    : 'normal';
  const plethPpv = s.isBronchospasm ? 0.3 : hypovolemic ? 0.25 : 0;
  // Curare cleft: spontaneous efforts against a partially-worn-off non-depolarising block
  const capnoPathology: 'normal' | 'curare_cleft' =
    s.nmbType === 'nondepolarizing' && s.tof >= 1 && s.tof <= 3 && !s.isApneic && !s.isVentilating
      ? 'curare_cleft' : 'normal';

  const [modules, setModules] = useState<ModuleSetup>({
    abp: true, bis: true, tof: false, vent: true, temp: true, glucose: false,
  });
  const [showModuleMenu, setShowModuleMenu] = useState(false);
  const [pulseBeat, setPulseBeat] = useState(false);
  const [editingLimit, setEditingLimit] = useState<string | null>(null);

  // Pulse heart-beat flash (driven by HR)
  useEffect(() => {
    if (!s.hr || s.isArrested) return;
    const ms = Math.max(200, 60000 / s.hr);
    const id = setInterval(() => setPulseBeat((b) => !b), ms / 2);
    return () => clearInterval(id);
  }, [s.hr, s.isArrested]);

  const isCritical = alarmPriority === 'high';
  const isWarning = alarmPriority === 'medium';

  const headerBg = isCritical
    ? 'bg-red-900/40 border-red-500'
    : isWarning
    ? 'bg-yellow-900/30 border-yellow-500'
    : 'border-gray-700';

  return (
    <div className="h-full bg-black flex flex-col font-mono text-white overflow-hidden relative">
      {/* Header */}
      <div className={`flex items-center justify-between px-3 py-1 border-b ${headerBg} bg-gray-900/60 flex-shrink-0`}>
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${isCritical ? 'bg-red-500 animate-pulse' : isWarning ? 'bg-yellow-400 animate-pulse' : 'bg-green-500'}`} />
          <span className="text-xs text-gray-400 uppercase tracking-widest">Patient Monitor</span>
          <span className={`text-xs font-bold px-2 py-0.5 rounded ${isCritical ? 'bg-red-700 text-red-100 animate-pulse' : isWarning ? 'bg-yellow-700 text-yellow-100' : 'bg-green-900 text-green-400'}`}>
            {isCritical ? '!!! CRITICAL !!!' : isWarning ? 'CAUTION' : 'STABLE'}
          </span>
          <span className="text-xs text-gray-500 hidden md:inline">Room 4 · Bed 1</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-gray-400">
            FiO2 <span className="text-cyan-300 font-bold">{Math.round(s.fio2 * 100)}%</span>
          </span>
          <span className="text-xs text-gray-500">
            T: <span className={`font-bold ${s.temp > 38.3 ? 'text-red-400' : s.temp < 35.5 ? 'text-blue-300' : 'text-gray-300'}`}>{s.temp.toFixed(1)}°C</span>
          </span>
          <button
            onClick={() => setShowModuleMenu(!showModuleMenu)}
            className="text-xs text-gray-400 hover:text-white px-2 py-1 border border-gray-700 rounded hover:border-gray-500 transition-colors"
          >
            Modules
          </button>
          {onShowCompletion && (
            <button
              onClick={onShowCompletion}
              className="text-xs text-white px-3 py-1 bg-blue-600 hover:bg-blue-500 rounded transition-colors"
            >
              Complete
            </button>
          )}
        </div>
      </div>

      {/* Module menu */}
      {showModuleMenu && (
        <div className="absolute right-4 top-12 z-50 bg-gray-900 border border-gray-600 rounded-lg shadow-2xl p-3 w-56">
          <p className="text-xs text-gray-400 mb-2 font-semibold uppercase">Optional Modules</p>
          {([
            ['abp', 'ABP (Arterial Line)'],
            ['bis', 'BIS (EEG)'],
            ['tof', 'TOF (Nerve Stim)'],
            ['vent', 'Ventilator Paws'],
            ['temp', 'Core Temperature'],
            ['glucose', 'POC Glucose'],
          ] as const).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2 cursor-pointer py-1 hover:text-white text-gray-300 text-xs">
              <input
                type="checkbox"
                checked={modules[key]}
                onChange={() => setModules((prev) => ({ ...prev, [key]: !prev[key] }))}
                className="accent-green-400"
              />
              {label}
            </label>
          ))}
          <button onClick={() => setShowModuleMenu(false)} className="mt-2 text-xs text-gray-500 hover:text-gray-300 w-full text-right">Close</button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto">
        {/* ECG */}
        <TraceRow
          onClick={() => setEditingLimit('hr')}
          icon={<Activity size={11} className="text-green-400" />}
          label="ECG II"
          labelColor="text-green-400"
          numberColor={
            s.rhythm === 'vfib' || s.rhythm === 'asystole' || s.rhythm === 'pea'
              ? 'text-red-500 animate-pulse'
              : s.hr < alarmLimits.hrLow || s.hr > alarmLimits.hrHigh
              ? 'text-red-400 animate-pulse'
              : 'text-green-400'
          }
          numberSize={46}
          value={s.hr === 0 || s.rhythm === 'vfib' || s.rhythm === 'asystole' || s.rhythm === 'pea' ? '---' : s.hr}
          unit="bpm"
          sub="HR"
          accent={pulseBeat && s.hr > 0 ? <div className="w-1.5 h-1.5 rounded-full bg-green-400 shadow-[0_0_6px_#00ff41]" /> : null}
          chips={[
            {
              label: getRhythmLabel(s.rhythm),
              color:
                s.rhythm === 'vfib' || s.rhythm === 'asystole' || s.rhythm === 'pea'
                  ? 'bg-red-700 text-white animate-pulse'
                  : s.rhythm !== 'nsr'
                  ? 'bg-yellow-800 text-yellow-200'
                  : 'text-green-600 bg-transparent',
            },
            ...(s.stSegment > 2 ? [{ label: `ST+${s.stSegment}mm`, color: 'bg-red-700 text-white animate-pulse' }] : []),
          ]}
          canvas={(w) => <ECGCanvas hr={s.hr} rhythm={s.rhythm} stSegment={s.stSegment} rr={respRate} width={w} height={78} />}
          height={78}
        />

        {/* SpO2 */}
        <TraceRow
          onClick={() => setEditingLimit('spo2')}
          icon={<Heart size={11} className={pulseBeat ? 'text-cyan-200' : 'text-cyan-400'} />}
          label="PLETH / SpO2"
          labelColor="text-cyan-400"
          numberColor={s.spo2 < alarmLimits.spo2Low ? 'text-red-500 animate-pulse' : 'text-cyan-400'}
          numberSize={42}
          value={s.spo2 < 1 ? '---' : Math.round(s.spo2)}
          unit="%"
          sub={`pulse ${s.hr}`}
          canvas={(w) => <SpO2Canvas spo2={s.spo2} hr={pulsatile ? s.hr : 0} isApneic={s.isApneic} rr={respRate} morphology={plethMorphology} ppvDepth={plethPpv} width={w} height={58} />}
          height={58}
        />

        {/* EtCO2 */}
        <TraceRow
          onClick={() => setEditingLimit('etco2')}
          icon={<Wind size={11} className="text-yellow-300" />}
          label="CAPNO / EtCO2"
          labelColor="text-yellow-300"
          numberColor={s.etco2 < alarmLimits.etco2Low || s.etco2 > alarmLimits.etco2High ? 'text-red-400 animate-pulse' : 'text-yellow-300'}
          numberSize={40}
          value={s.etco2 === 0 ? '---' : Math.round(s.etco2)}
          unit="mmHg"
          sub={`RR ${s.rr}`}
          chips={[
            ...(s.etco2 > alarmLimits.etco2High ? [{ label: 'HIGH', color: 'bg-red-700 text-white animate-pulse' }] : []),
            ...(s.etco2 < alarmLimits.etco2Low && s.etco2 > 0 ? [{ label: 'LOW', color: 'bg-red-700 text-white animate-pulse' }] : []),
            ...(s.isBronchospasm ? [{ label: 'BRONCHOSPASM', color: 'bg-red-700 text-white animate-pulse' }] : []),
          ]}
          canvas={(w) => (
            <EtCO2Canvas
              etco2={s.etco2}
              rr={s.rr}
              isApneic={s.isApneic}
              isIntubated={s.isIntubated}
              isMasked={s.isMasked}
              isBronchospasm={s.isBronchospasm}
              pathology={capnoPathology}
              hr={s.hr}
              width={w}
              height={58}
            />
          )}
          height={58}
        />

        {/* NIBP */}
        <div 
          className="flex-shrink-0 border-b border-gray-800/60 px-3 py-2 cursor-pointer hover:bg-white/5 transition-colors"
          onClick={() => setEditingLimit('bpSys')}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Radio size={11} className="text-gray-300" />
              <span className="text-gray-400 text-xs font-bold tracking-widest">NIBP</span>
              {nibpCycling && <span className="text-xs text-gray-500 animate-pulse">cycling...</span>}
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className={`font-black leading-none tabular-nums ${ (s.bpSys < alarmLimits.bpSysLow && s.bpSys > 0) || s.bpSys > alarmLimits.bpSysHigh ? 'text-red-400 animate-pulse' : 'text-white'}`}
                  style={{ fontSize: 30 }}>
                  {s.bpSys > 0 ? `${Math.round(s.bpSys)}/${Math.round(s.bpDia)}` : '---/---'}
                </div>
                <div className="text-gray-500 text-xs">(MAP {s.map > 0 ? Math.round(s.map) : '--'})</div>
              </div>
              <button
                onClick={(e) => { e.stopPropagation(); cycleNIBP(); }}
                disabled={nibpCycling}
                className="text-xs px-2 py-1 border border-gray-600 text-gray-400 rounded hover:border-gray-400 hover:text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Cycle
              </button>
            </div>
          </div>
        </div>

        {/* ABP (optional) */}
        {modules.abp && (
          <TraceRow
            icon={<Zap size={11} className="text-red-400" />}
            label="ART / ABP"
            labelColor="text-red-400"
            numberColor="text-red-400"
            numberSize={24}
            value={s.bpSys > 0 ? `${Math.round(s.bpSys)}/${Math.round(s.bpDia)}` : '---'}
            unit="mmHg"
            sub={`MAP ${s.map > 0 ? Math.round(s.map) : '--'}`}
            canvas={(w) => <ABPCanvas bpSys={s.bpSys} bpDia={s.bpDia} hr={pulsatile ? s.hr : 0} rr={respRate} pathology={abpPathology} width={w} height={52} />}
            height={52}
          />
        )}

        {/* BIS */}
        {modules.bis && (
          <div className="flex-shrink-0 border-b border-gray-800/60 px-3 py-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Brain size={11} className="text-white" />
                <span className="text-gray-300 text-xs font-bold tracking-widest">BIS</span>
                <span className="text-xs text-gray-500">
                  {s.bis <= 40 ? 'Deep GA' : s.bis <= 60 ? 'General Anesthesia' : s.bis <= 80 ? 'Light Sedation' : 'Awake'}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-32 bg-gray-800 rounded-full h-2">
                  <div
                    className="h-2 rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.max(0, Math.min(100, s.bis))}%`,
                      background: s.bis < 40 ? '#6b7280' : s.bis <= 60 ? '#22c55e' : s.bis <= 80 ? '#eab308' : '#ef4444',
                    }}
                  />
                </div>
                <span className={`font-black text-2xl tabular-nums ${s.bis < 40 ? 'text-gray-400' : s.bis <= 60 ? 'text-white' : 'text-yellow-400'}`}>
                  {Math.round(s.bis)}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* TOF — twitch bars sized by tofRatio when nondepolarizing (fade pattern);
                  uniform height when depolarizing (no fade) */}
        {modules.tof && (
          <div className="flex-shrink-0 border-b border-gray-800/60 px-3 py-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold tracking-widest" style={{ color: '#c084fc' }}>TOF</span>
                <span className="text-xs text-gray-500">Train-of-Four</span>
                {s.nmbType === 'depolarizing' && (
                  <span className="text-xs px-1.5 rounded bg-green-900 text-green-300 font-bold">DEPOL · NO FADE</span>
                )}
                {s.nmbType === 'nondepolarizing' && (
                  <span className="text-xs px-1.5 rounded bg-purple-900 text-purple-200 font-bold">
                    NONDEPOL · FADE {Math.round(s.tofRatio * 100)}%
                  </span>
                )}
              </div>
              <div className="flex items-end gap-1.5">
                {[0, 1, 2, 3].map((i) => {
                  const present = i < s.tof;
                  // For nondepolarizing block, each successive twitch fades; for
                  // depolarizing block, all twitches are equal height.
                  const fadeFactor = s.nmbType === 'nondepolarizing'
                    ? Math.max(0.25, 1 - (i / 3) * (1 - s.tofRatio))
                    : 1;
                  const heightPx = present ? Math.round(28 * fadeFactor) : 6;
                  return (
                    <div
                      key={i}
                      className="w-5 rounded transition-all duration-300"
                      style={{
                        height: `${heightPx}px`,
                        background: present ? '#c084fc' : '#1f1f2e',
                        border: '1px solid',
                        borderColor: present ? '#c084fc' : '#3f3f5e',
                        boxShadow: present ? '0 0 8px #c084fc' : 'none',
                      }}
                    />
                  );
                })}
                <span style={{ color: '#c084fc' }} className="font-black text-lg ml-1 tabular-nums">{s.tof}/4</span>
              </div>
            </div>
          </div>
        )}

        {/* Ventilator */}
        {modules.vent && (s.isIntubated || s.isVentilating) && (
          <div className="flex-shrink-0 border-b border-gray-800/60 px-3 py-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Gauge size={11} className="text-sky-300" />
                <span className="text-sky-300 text-xs font-bold tracking-widest">VENT</span>
                <span className="text-xs text-gray-500">
                  {s.isVentilating
                    ? `${s.ventMode} · ${s.ventMode === 'VC' ? `TV ${s.ventTV} mL` : `Pinsp ${s.ventPinsp}`} · RR ${s.ventRR} · PEEP ${s.ventPEEP} · I:E 1:${s.ventIE}`
                    : 'Standby'}
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <Stat label="PIP" value={`${Math.round(s.peakPressure)}`} unit="cm H2O" alert={s.peakPressure > 35} />
                <Stat label="FiO2" value={`${Math.round(s.fio2 * 100)}`} unit="%" />
                <Stat label="RR" value={`${Math.round(s.rr)}`} unit="/min" />
              </div>
            </div>
            {/* Inhalation agent end-tidal % display */}
            {(s.etSevoflurane > 0 || s.etIsoflurane > 0 || s.etDesflurane > 0 || s.etN2O > 0) && (
              <div className="flex items-center gap-3 mt-1 text-xs text-emerald-300">
                <span className="text-gray-500 tracking-widest">ET-AGENT</span>
                {s.etSevoflurane > 0 && <span>Sevo {s.etSevoflurane.toFixed(1)}%</span>}
                {s.etIsoflurane > 0 && <span>Iso {s.etIsoflurane.toFixed(1)}%</span>}
                {s.etDesflurane > 0 && <span>Des {s.etDesflurane.toFixed(1)}%</span>}
                {s.etN2O > 0 && <span>N₂O {Math.round(s.etN2O)}%</span>}
              </div>
            )}
          </div>
        )}

        {/* Temperature */}
        {modules.temp && (
          <div className="flex-shrink-0 border-b border-gray-800/60 px-3 py-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Thermometer size={11} className={s.temp > 38.3 ? 'text-red-400' : s.temp < 35.5 ? 'text-sky-300' : 'text-gray-300'} />
                <span className="text-gray-300 text-xs font-bold tracking-widest">TEMP (core)</span>
              </div>
              <span className={`font-black text-2xl tabular-nums ${s.temp > 38.3 ? 'text-red-400 animate-pulse' : s.temp < 35.5 ? 'text-sky-300' : 'text-gray-100'}`}>
                {s.temp.toFixed(1)}°C
              </span>
            </div>
          </div>
        )}

        {/* Glucose */}
        {modules.glucose && (
          <div className="flex-shrink-0 border-b border-gray-800/60 px-3 py-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Droplet size={11} className="text-pink-300" />
                <span className="text-gray-300 text-xs font-bold tracking-widest">GLUC</span>
              </div>
              <span className={`font-black text-2xl tabular-nums ${s.glucose < 70 || s.glucose > 200 ? 'text-yellow-400' : 'text-pink-200'}`}>
                {s.glucose} <span className="text-xs text-gray-500">mg/dL</span>
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Status bar */}
      <div className="flex-shrink-0 px-3 py-2 bg-gray-900/80 border-t border-gray-800 flex items-center gap-2 flex-wrap">
        <StatusBadge label="Airway" value={s.isIntubated ? 'INTUBATED' : s.isMasked ? 'MASK' : 'NATURAL'} color={s.isIntubated ? 'green' : s.isMasked ? 'blue' : 'gray'} />
        <StatusBadge label="" value={s.isVentilating ? 'VENTILATED' : s.isApneic ? 'APNEIC' : `RR ${s.rr}`} color={s.isVentilating ? 'green' : s.isApneic ? 'red' : 'gray'} />
        <StatusBadge label="NMB" value={s.isParalyzed ? 'PARALYZED' : 'INTACT'} color={s.isParalyzed ? 'yellow' : 'gray'} />
        {s.preoxygenated && <StatusBadge label="" value="PRE-OX" color="blue" />}
        {s.fasciculations && <StatusBadge label="" value="FASC" color="orange" />}
        {s.seizures && <StatusBadge label="" value="SEIZURE" color="red" />}
        {s.sweating && <StatusBadge label="" value="DIAPHORETIC" color="orange" />}
        {s.isBronchospasm && <StatusBadge label="" value="BRONCHO" color="red" />}
        {s.isLaryngospasm && <StatusBadge label="" value="LARYNGOSPASM" color="red" />}
        {s.status === 'dead' && <StatusBadge label="" value="DEATH" color="red" />}
      </div>

      {/* Limit Setters */}
      {editingLimit === 'hr' && (
        <LimitSetter 
          label="Heart Rate" 
          low={alarmLimits.hrLow} high={alarmLimits.hrHigh}
          onClose={() => setEditingLimit(null)}
          onSave={(l, h) => setAlarmLimits({ hrLow: l, hrHigh: h })}
        />
      )}
      {editingLimit === 'spo2' && (
        <LimitSetter 
          label="SpO2" 
          low={alarmLimits.spo2Low} high={100} noHigh
          onClose={() => setEditingLimit(null)}
          onSave={(l) => setAlarmLimits({ spo2Low: l })}
          max={100}
        />
      )}
      {editingLimit === 'etco2' && (
        <LimitSetter 
          label="EtCO2" 
          low={alarmLimits.etco2Low} high={alarmLimits.etco2High}
          onClose={() => setEditingLimit(null)}
          onSave={(l, h) => setAlarmLimits({ etco2Low: l, etco2High: h })}
        />
      )}
      {editingLimit === 'bpSys' && (
        <LimitSetter 
          label="BP Systolic" 
          low={alarmLimits.bpSysLow} high={alarmLimits.bpSysHigh}
          onClose={() => setEditingLimit(null)}
          onSave={(l, h) => setAlarmLimits({ bpSysLow: l, bpSysHigh: h })}
        />
      )}
    </div>
  );
}

function TraceRow({
  icon, label, labelColor, numberColor, numberSize, value, unit, sub, chips, canvas, accent, height, onClick,
}: {
  icon: React.ReactNode;
  label: string;
  labelColor: string;
  numberColor: string;
  numberSize: number;
  value: React.ReactNode;
  unit: string;
  sub?: string;
  chips?: { label: string; color: string }[];
  accent?: React.ReactNode;
  canvas: (width: number) => React.ReactNode;
  height: number;
  onClick?: () => void;
}) {
  const [ref, w] = useContainerWidth();
  return (
    <div 
      className={`flex-shrink-0 border-b border-gray-800/60 ${onClick ? 'cursor-pointer hover:bg-white/5 transition-colors' : ''}`}
      onClick={onClick}
    >
      <div className="flex items-stretch">
        <div ref={ref} className="flex-1 px-2 pt-1 pb-0 min-w-0">
          <div className="flex items-center gap-1 mb-0.5 flex-wrap">
            {icon}
            <span className={`${labelColor} text-xs font-bold tracking-widest`}>{label}</span>
            {chips?.map((c, i) => (
              <span key={i} className={`text-xs px-1.5 rounded font-bold ${c.color}`}>{c.label}</span>
            ))}
            {accent && <span className="ml-auto">{accent}</span>}
          </div>
          <div style={{ height }}>{canvas(w || 520)}</div>
        </div>
        <div className="w-28 flex flex-col items-end justify-center pr-3 gap-0.5 flex-shrink-0">
          <span className={`font-black leading-none tabular-nums ${numberColor}`} style={{ fontSize: numberSize }}>
            {value}
          </span>
          <span className={`${labelColor} opacity-60 text-xs`}>{unit}</span>
          {sub && <span className={`${labelColor} opacity-50 text-xs`}>{sub}</span>}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, unit, alert }: { label: string; value: string; unit: string; alert?: boolean }) {
  return (
    <div className="flex items-baseline gap-1">
      <span className="text-gray-500">{label}</span>
      <span className={`font-bold tabular-nums ${alert ? 'text-red-400 animate-pulse' : 'text-sky-200'}`}>{value}</span>
      <span className="text-gray-500">{unit}</span>
    </div>
  );
}

function StatusBadge({ label, value, color }: { label: string; value: string; color: string }) {
  const colorMap: Record<string, string> = {
    green: 'text-green-400 border-green-800 bg-green-950/60',
    red: 'text-red-400 border-red-800 bg-red-950/60 animate-pulse',
    yellow: 'text-yellow-400 border-yellow-800 bg-yellow-950/60',
    blue: 'text-blue-400 border-blue-800 bg-blue-950/60',
    gray: 'text-gray-400 border-gray-700 bg-gray-900/60',
    orange: 'text-orange-400 border-orange-800 bg-orange-950/60',
  };
  return (
    <div className={`text-xs px-2 py-0.5 border rounded ${colorMap[color]}`}>
      {label && <span className="text-gray-500 mr-1">{label}:</span>}{value}
    </div>
  );
}
