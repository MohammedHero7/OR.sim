import React, { useEffect, useRef, useState } from 'react';
import { BellRing, Flag, Heart, SlidersHorizontal } from 'lucide-react';
import { useSim } from '../../context/SimulationContext';
import { getRhythmLabel } from '../../engine/physiologyEngine';
import { ActiveAlarm, AlarmSource, activeAlarms, highestPriority } from '../../engine/alarms';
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

type LimitKey = 'hr' | 'spo2' | 'etco2' | 'bpSys';
type Priority = ActiveAlarm['priority'];

function useContainerSize(): [React.RefObject<HTMLDivElement>, { w: number; h: number }] {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, []);
  return [ref, size];
}

const alarmCls = (p?: Priority) => (p === 'high' ? 'alarm-high' : p === 'medium' ? 'alarm-medium' : '');

export default function VitalMonitor({ onShowCompletion }: { onShowCompletion?: () => void }) {
  const {
    patientState,
    nibpCycling,
    cycleNIBP,
    alarmLimits,
    setAlarmLimits,
    isRunning,
  } = useSim();
  const s = patientState;
  const pulseless = s.isArrested || s.rhythm === 'vfib' || s.rhythm === 'asystole' || s.rhythm === 'pea';
  // VF / asystole / PEA produce no arterial pulse, so pleth and ABP go flat.
  const pulsatile = !pulseless;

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
  const [editingLimit, setEditingLimit] = useState<LimitKey | null>(null);

  // Pulse heart-beat flash (driven by HR)
  useEffect(() => {
    if (!s.hr || s.isArrested) return;
    const ms = Math.max(200, 60000 / s.hr);
    const id = setInterval(() => setPulseBeat((b) => !b), ms / 2);
    return () => clearInterval(id);
  }, [s.hr, s.isArrested]);

  const alarms = isRunning ? activeAlarms(s, alarmLimits) : [];
  const priority = highestPriority(alarms);
  const alarmFor = (...sources: AlarmSource[]) => alarms.find((a) => sources.includes(a.source))?.priority;

  const bpText = s.bpSys > 0 ? `${Math.round(s.bpSys)}/${Math.round(s.bpDia)}` : '---/---';
  const mapText = `MAP ${s.map > 0 ? Math.round(s.map) : '--'}`;
  const agents = [
    s.etSevoflurane > 0 && `Sevo ${s.etSevoflurane.toFixed(1)}%`,
    s.etIsoflurane > 0 && `Iso ${s.etIsoflurane.toFixed(1)}%`,
    s.etDesflurane > 0 && `Des ${s.etDesflurane.toFixed(1)}%`,
    s.etN2O > 0 && `N₂O ${Math.round(s.etN2O)}%`,
  ].filter(Boolean);

  return (
    <div className="h-full bg-screen flex flex-col text-screen-text overflow-hidden relative">
      {/* Alarm line — the one place that says what is wrong, in words */}
      <div className="flex items-stretch justify-between gap-2 border-b border-screen-line bg-screen-panel flex-shrink-0 min-h-[40px]">
        <div
          className={`flex flex-1 min-w-0 items-center gap-2 px-3 text-sm ${alarmCls(priority === 'none' ? undefined : (priority as Priority))}`}
          role="status"
          aria-live={priority === 'high' ? 'assertive' : 'polite'}
        >
          {alarms.length > 0 ? (
            <>
              <BellRing size={16} className="flex-shrink-0" aria-hidden="true" />
              <span className="font-bold truncate">{alarms[0].message}</span>
              {alarms.length > 1 && (
                <span
                  className="flex-shrink-0 rounded bg-black/25 px-1.5 text-xs font-semibold leading-5 text-white"
                  title={alarms.slice(1).map((a) => a.message).join('\n')}
                >
                  +{alarms.length - 1} more
                </span>
              )}
            </>
          ) : (
            <>
              <span className={`h-2 w-2 rounded-full ${isRunning ? 'bg-ecg' : 'bg-screen-dim'}`} />
              <span className="text-screen-dim">{isRunning ? 'No active alarms' : 'Simulation paused, alarms off'}</span>
            </>
          )}
        </div>
        <div className="flex items-center gap-2 pr-2 flex-shrink-0">
          <button
            onClick={() => setShowModuleMenu(!showModuleMenu)}
            aria-expanded={showModuleMenu}
            className="or-focus-light flex items-center gap-1.5 text-xs text-screen-text px-2.5 h-7 border border-screen-line rounded hover:bg-screen-line transition-colors"
          >
            <SlidersHorizontal size={13} />
            <span className="hidden sm:inline">Modules</span>
          </button>
          {onShowCompletion && (
            <button
              onClick={onShowCompletion}
              className="or-focus-light flex items-center gap-1.5 text-xs font-semibold text-ink px-2.5 h-7 bg-white hover:bg-line rounded transition-colors"
            >
              <Flag size={13} />
              End case
            </button>
          )}
        </div>
      </div>

      {/* Module menu */}
      {showModuleMenu && (
        <div className="absolute right-2 top-11 z-50 bg-surface text-ink border border-line rounded-lg shadow-xl p-3 w-60">
          <p className="text-sm mb-2 font-semibold">Show on monitor</p>
          {([
            ['abp', 'Arterial line (ABP)'],
            ['bis', 'BIS (processed EEG)'],
            ['tof', 'Train-of-four'],
            ['vent', 'Ventilator readings'],
            ['temp', 'Core temperature'],
            ['glucose', 'Blood glucose'],
          ] as const).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2 cursor-pointer py-1.5 text-sm text-ink-2 hover:text-ink">
              <input
                type="checkbox"
                checked={modules[key]}
                onChange={() => setModules((prev) => ({ ...prev, [key]: !prev[key] }))}
                className="accent-accent h-4 w-4"
              />
              {label}
            </label>
          ))}
          <button onClick={() => setShowModuleMenu(false)} className="or-focus mt-2 text-sm font-medium text-accent hover:text-accent-dark">
            Done
          </button>
        </div>
      )}

      {/* Waveforms share whatever height there is, so no channel scrolls away */}
      <div className="flex-1 min-h-0 flex flex-col overflow-y-auto">
        <TraceRow
          color="text-ecg"
          label="ECG II"
          note={getRhythmLabel(s.rhythm)}
          noteAlarm={alarmFor('rhythm')}
          noteWarn={s.rhythm !== 'nsr'}
          extra={s.stSegment > 2 ? `ST +${s.stSegment} mm` : undefined}
          name="HR"
          unit="bpm"
          limits={[alarmLimits.hrLow, alarmLimits.hrHigh]}
          alarm={alarmFor('hr', 'rhythm')}
          value={s.hr === 0 || pulseless ? '---' : s.hr}
          icon={<Heart size={12} className={pulseBeat && s.hr > 0 && !pulseless ? 'opacity-100' : 'opacity-20'} fill="currentColor" />}
          onEditLimits={() => setEditingLimit('hr')}
          canvas={(w, h) => <ECGCanvas hr={s.hr} rhythm={s.rhythm} stSegment={s.stSegment} rr={respRate} width={w} height={h} />}
        />
        {modules.abp && (
          <TraceRow
            color="text-art"
            label="ABP"
            name="ABP"
            unit="mmHg"
            limits={[alarmLimits.bpSysLow, alarmLimits.bpSysHigh]}
            alarm={alarmFor('bp')}
            value={bpText}
            small
            sub={mapText}
            onEditLimits={() => setEditingLimit('bpSys')}
            canvas={(w, h) => <ABPCanvas bpSys={s.bpSys} bpDia={s.bpDia} hr={pulsatile ? s.hr : 0} rr={respRate} pathology={abpPathology} width={w} height={h} />}
          />
        )}
        <TraceRow
          color="text-pleth"
          label="Pleth"
          name="SpO₂"
          unit="%"
          limits={[alarmLimits.spo2Low, null]}
          alarm={alarmFor('spo2')}
          value={s.spo2 < 1 ? '---' : Math.round(s.spo2)}
          onEditLimits={() => setEditingLimit('spo2')}
          canvas={(w, h) => <SpO2Canvas spo2={s.spo2} hr={pulsatile ? s.hr : 0} isApneic={s.isApneic} rr={respRate} morphology={plethMorphology} ppvDepth={plethPpv} width={w} height={h} />}
        />
        <TraceRow
          color="text-capno"
          label="CO₂"
          name="EtCO₂"
          unit="mmHg"
          extra={s.isBronchospasm ? 'Bronchospasm' : undefined}
          limits={[alarmLimits.etco2Low, alarmLimits.etco2High]}
          alarm={alarmFor('etco2')}
          value={s.etco2 === 0 ? '---' : Math.round(s.etco2)}
          sub={`RR ${Math.round(s.rr)}`}
          onEditLimits={() => setEditingLimit('etco2')}
          canvas={(w, h) => (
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
              height={h}
            />
          )}
        />
      </div>

      {/* Numbers without a waveform */}
      <div className="flex-shrink-0 flex flex-wrap gap-px bg-screen-line border-t border-screen-line">
        <Tile label="NIBP" unit="mmHg" className="flex-[2_1_190px]">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setEditingLimit('bpSys')}
              title="Set alarm limits"
              className={`or-focus-light rounded px-1 -mx-1 font-monitor text-[26px] leading-8 ${alarmCls(alarmFor('bp')) || 'text-white'}`}
            >
              {bpText}
            </button>
            <span className="text-xs text-screen-dim whitespace-nowrap">{mapText}</span>
            <button
              onClick={cycleNIBP}
              disabled={nibpCycling}
              className="or-focus-light text-xs px-2 h-7 border border-screen-line text-screen-text rounded hover:bg-screen-line transition-colors disabled:opacity-60 disabled:cursor-wait"
            >
              {nibpCycling ? 'Measuring' : 'Measure'}
            </button>
          </div>
        </Tile>

        {modules.temp && (
          <Tile label="Temp" unit="°C" className="flex-[1_1_84px]">
            <span className={`font-monitor text-[26px] leading-8 ${s.temp > 38.3 ? 'text-art' : s.temp < 35.5 ? 'text-pleth' : 'text-white'}`}>
              {s.temp.toFixed(1)}
            </span>
          </Tile>
        )}

        {modules.bis && (
          <Tile
            label="BIS"
            unit={s.bis <= 40 ? 'Deep' : s.bis <= 60 ? 'General anaesthesia' : s.bis <= 80 ? 'Light' : 'Awake'}
            className="flex-[1_1_120px]"
          >
            <div className="flex items-center gap-2">
              <span className="font-monitor text-[26px] leading-8 text-white">{Math.round(s.bis)}</span>
              {/* 40-60 is the target band for general anaesthesia */}
              <div className="relative h-1.5 flex-1 min-w-[40px] rounded-full bg-screen-line" aria-hidden="true">
                <div className="absolute inset-y-0 left-[40%] w-[20%] rounded-full bg-ecg/60" />
                <div
                  className="absolute -top-1 h-3.5 w-0.5 bg-white transition-all duration-500"
                  style={{ left: `${Math.max(0, Math.min(100, s.bis))}%` }}
                />
              </div>
            </div>
          </Tile>
        )}

        {/* TOF — twitch bars sized by tofRatio when nondepolarizing (fade pattern);
            uniform height when depolarizing (no fade) */}
        {modules.tof && (
          <Tile
            label="TOF"
            unit={
              s.nmbType === 'depolarizing' ? 'Depolarizing, no fade'
                : s.nmbType === 'nondepolarizing' ? `Ratio ${Math.round(s.tofRatio * 100)}%`
                  : ''
            }
            className="flex-[1_1_130px]"
          >
            <div className="flex items-end gap-2">
              <span className="font-monitor text-[26px] leading-8 text-white">{s.tof}/4</span>
              <div className="flex items-end gap-1 pb-1" aria-hidden="true">
                {[0, 1, 2, 3].map((i) => {
                  const present = i < s.tof;
                  const fadeFactor = s.nmbType === 'nondepolarizing'
                    ? Math.max(0.25, 1 - (i / 3) * (1 - s.tofRatio))
                    : 1;
                  return (
                    <div
                      key={i}
                      className={`w-2 rounded-sm transition-all duration-300 ${present ? 'bg-white' : 'bg-screen-line'}`}
                      style={{ height: present ? Math.round(22 * fadeFactor) : 4 }}
                    />
                  );
                })}
              </div>
            </div>
          </Tile>
        )}

        {modules.glucose && (
          <Tile label="Glucose" unit="mg/dL" className="flex-[1_1_84px]">
            <span className={`font-monitor text-[26px] leading-8 ${s.glucose < 70 || s.glucose > 200 ? 'text-capno' : 'text-white'}`}>
              {Math.round(s.glucose)}
            </span>
          </Tile>
        )}

        {modules.vent && (
          <Tile
            label={s.isVentilating ? `Vent ${s.ventMode}` : 'FiO₂'}
            unit={agents.length ? agents.join('  ') : s.isVentilating ? `RR ${s.ventRR}  PEEP ${s.ventPEEP}  I:E 1:${s.ventIE}` : ''}
            className="flex-[1.4_1_120px]"
          >
            <div className="flex items-baseline gap-3 leading-8">
              <span className="font-monitor text-[26px] text-white">{Math.round(s.fio2 * 100)}<span className="text-xs text-screen-dim">%</span></span>
              {(s.isIntubated || s.isVentilating) && (
                <span className={`text-xs whitespace-nowrap ${s.peakPressure > 35 ? 'text-art font-bold' : 'text-screen-text'}`}>
                  PIP {Math.round(s.peakPressure)} cmH₂O
                </span>
              )}
            </div>
          </Tile>
        )}
      </div>

      {/* Patient status */}
      <div className="flex-shrink-0 px-3 py-1.5 bg-screen-panel border-t border-screen-line flex items-center gap-x-4 gap-y-1 flex-wrap text-xs">
        <Status label="Airway" value={s.isIntubated ? 'Intubated' : s.isMasked ? 'Mask' : 'Natural'} />
        <Status
          label="Breathing"
          value={s.isVentilating ? 'Ventilated' : s.isApneic ? 'Apnoeic' : 'Spontaneous'}
          tone={!s.isVentilating && s.isApneic ? 'bad' : undefined}
        />
        <Status label="Relaxation" value={s.isParalyzed ? 'Paralysed' : 'None'} tone={s.isParalyzed ? 'warn' : undefined} />
        {s.preoxygenated && <Status label="" value="Pre-oxygenated" />}
        {s.fasciculations && <Status label="" value="Fasciculations" tone="warn" />}
        {s.sweating && <Status label="" value="Diaphoretic" tone="warn" />}
        {s.seizures && <Status label="" value="Seizure" tone="bad" />}
        {s.isBronchospasm && <Status label="" value="Bronchospasm" tone="bad" />}
        {s.isLaryngospasm && <Status label="" value="Laryngospasm" tone="bad" />}
        {s.status === 'dead' && <Status label="" value="Deceased" tone="bad" />}
      </div>

      {/* Limit setters */}
      {editingLimit === 'hr' && (
        <LimitSetter
          label="Heart rate"
          unit="bpm"
          low={alarmLimits.hrLow} high={alarmLimits.hrHigh}
          onClose={() => setEditingLimit(null)}
          onSave={(l, h) => setAlarmLimits({ hrLow: l, hrHigh: h })}
        />
      )}
      {editingLimit === 'spo2' && (
        <LimitSetter
          label="SpO₂"
          unit="%"
          low={alarmLimits.spo2Low} high={100} noHigh
          onClose={() => setEditingLimit(null)}
          onSave={(l) => setAlarmLimits({ spo2Low: l })}
          max={100}
        />
      )}
      {editingLimit === 'etco2' && (
        <LimitSetter
          label="EtCO₂"
          unit="mmHg"
          low={alarmLimits.etco2Low} high={alarmLimits.etco2High}
          onClose={() => setEditingLimit(null)}
          onSave={(l, h) => setAlarmLimits({ etco2Low: l, etco2High: h })}
        />
      )}
      {editingLimit === 'bpSys' && (
        <LimitSetter
          label="Systolic BP"
          unit="mmHg"
          low={alarmLimits.bpSysLow} high={alarmLimits.bpSysHigh}
          onClose={() => setEditingLimit(null)}
          onSave={(l, h) => setAlarmLimits({ bpSysLow: l, bpSysHigh: h })}
        />
      )}
    </div>
  );
}

/** One channel: its waveform, and its number in the same colour beside it. */
function TraceRow({
  color, label, note, noteAlarm, noteWarn, extra, name, unit, limits, alarm, value, small, sub, icon, canvas, onEditLimits,
}: {
  color: string;
  label: string;
  note?: string;
  noteAlarm?: Priority;
  noteWarn?: boolean;
  extra?: string;
  name: string;
  unit: string;
  limits: [number, number | null];
  alarm?: Priority;
  value: React.ReactNode;
  small?: boolean;
  sub?: string;
  icon?: React.ReactNode;
  canvas: (width: number, height: number) => React.ReactNode;
  onEditLimits: () => void;
}) {
  const [ref, { w, h }] = useContainerSize();
  return (
    <div className={`flex-1 min-h-[66px] flex items-stretch border-b border-screen-line last:border-b-0 ${color}`}>
      <div className="relative flex-1 min-w-0">
        <div ref={ref} className="absolute inset-0 overflow-hidden">{w > 0 && h > 0 && canvas(w, h)}</div>
        <div className="absolute left-1 top-0.5 flex items-center gap-2 text-xs font-semibold">
          <span className="rounded bg-screen/80 px-1 leading-5">{label}</span>
          {note && (
            <span className={`rounded px-1.5 leading-5 ${noteAlarm ? alarmCls(noteAlarm) : noteWarn ? 'bg-capno text-screen' : 'font-normal bg-screen/80'}`}>
              {note}
            </span>
          )}
          {extra && <span className="rounded px-1.5 leading-5 bg-alarm-high text-white">{extra}</span>}
        </div>
      </div>
      <button
        type="button"
        onClick={onEditLimits}
        title={`Set ${name} alarm limits`}
        aria-label={`${name} ${value} ${unit}. Set alarm limits`}
        className={`or-focus-light w-[132px] sm:w-[168px] flex-shrink-0 flex flex-col justify-between border-l border-screen-line px-2.5 py-1 text-left hover:brightness-125 ${alarmCls(alarm)}`}
      >
        <span className="flex w-full items-center justify-between text-xs leading-4">
          <span className="flex items-center gap-1 font-semibold">{name} {icon}</span>
          <span className="font-normal opacity-80">{unit}</span>
        </span>
        <span className="flex w-full items-end justify-between">
          <span className="flex flex-col text-[11px] leading-[13px] opacity-80 tabular-nums">
            {sub && <span className="font-semibold whitespace-nowrap">{sub}</span>}
            {limits[1] !== null && !sub && <span>{limits[1]}</span>}
            {!sub && <span>{limits[0]}</span>}
            {sub && <span className={small ? 'hidden sm:inline' : 'whitespace-nowrap'}>{limits[0]}–{limits[1]}</span>}
          </span>
          <span className={`font-monitor leading-none ${small ? 'text-[22px] sm:text-[30px]' : 'text-[40px] sm:text-[44px]'}`}>{value}</span>
        </span>
      </button>
    </div>
  );
}

function Tile({ label, unit, className = '', children }: { label: string; unit?: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={`bg-screen px-3 py-1.5 min-w-0 ${className}`}>
      <div className="flex justify-between gap-2 text-xs text-screen-dim leading-4">
        <span className="font-semibold text-screen-text whitespace-nowrap">{label}</span>
        <span className="truncate">{unit}</span>
      </div>
      {children}
    </div>
  );
}

function Status({ label, value, tone }: { label: string; value: string; tone?: 'warn' | 'bad' }) {
  return (
    <span className="whitespace-nowrap">
      {label && <span className="text-screen-dim mr-1.5">{label}</span>}
      <span className={tone === 'bad' ? 'rounded bg-alarm-high px-1.5 py-0.5 font-semibold text-white' : tone === 'warn' ? 'font-semibold text-capno' : 'font-medium text-screen-text'}>
        {value}
      </span>
    </span>
  );
}
