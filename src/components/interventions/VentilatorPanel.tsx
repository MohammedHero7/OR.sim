import { Gauge, Wind, Activity, AlertTriangle } from 'lucide-react';
import { useSim } from '../../context/SimulationContext';
import { VentMode } from '../../types';
import { SliderRow } from './controls';

const MODES: { id: VentMode; label: string; sub: string }[] = [
  { id: 'VC', label: 'VC', sub: 'Volume control' },
  { id: 'PC', label: 'PC', sub: 'Pressure control' },
  { id: 'PSV', label: 'PSV', sub: 'Pressure support' },
  { id: 'SIMV', label: 'SIMV', sub: 'Synchronized IMV' },
];

export default function VentilatorPanel() {
  const { patientState: s, setVentilator, setFio2, setInhalationAgent, performAirwayAction } = useSim();

  const ventReady = s.isIntubated;
  const minuteVentilation =
    s.ventMode === 'VC' ? Math.round((s.ventRR * s.ventTV) / 100) / 10 : null; // L/min, 1 dp

  return (
    <div className="p-3 space-y-3">
      {!ventReady && (
        <div className="rounded-lg border border-warn/40 bg-warn-soft p-3 text-warn text-[13px] flex items-start gap-2">
          <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
          <div>
            <div className="font-bold">Patient is not intubated.</div>
            <div className="text-ink-2">
              Mechanical ventilator settings are inactive until an ETT or supraglottic airway
              is in place. Intubate from the Airway tab first.
            </div>
          </div>
        </div>
      )}

      {/* --- Mode selector ----------------------------------------------- */}
      <Section title="Mode" icon={<Gauge size={12} />}>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {MODES.map((m) => (
            <button
              key={m.id}
              disabled={!ventReady}
              onClick={() => setVentilator({ ventMode: m.id })}
              className={`or-focus px-3 py-2 rounded-md border text-left transition-colors
                ${s.ventMode === m.id
                  ? 'border-accent bg-accent text-white'
                  : 'border-line-strong bg-surface text-ink hover:border-accent'}
                disabled:opacity-45 disabled:cursor-not-allowed`}
            >
              <div className="text-sm font-bold leading-tight">{m.label}</div>
              <div className="text-xs opacity-70">{m.sub}</div>
            </button>
          ))}
        </div>
      </Section>

      {/* --- Vent settings ---------------------------------------------- */}
      <Section title="Settings" icon={<Activity size={12} />}>
        <div className="grid grid-cols-2 gap-3">
          <SliderRow
            label="Respiratory rate"
            unit="/min"
            min={4}
            max={40}
            step={1}
            disabled={!ventReady}
            value={s.ventRR}
            onChange={(v) => setVentilator({ ventRR: v })}
          />
          {(s.ventMode === 'VC' || s.ventMode === 'SIMV') && (
            <SliderRow
              label="Tidal volume"
              unit="mL"
              min={150}
              max={900}
              step={10}
              disabled={!ventReady}
              value={s.ventTV}
              onChange={(v) => setVentilator({ ventTV: v })}
            />
          )}
          {(s.ventMode === 'PC' || s.ventMode === 'PSV') && (
            <SliderRow
              label="Inspiratory pressure"
              unit="cm H₂O"
              min={5}
              max={40}
              step={1}
              disabled={!ventReady}
              value={s.ventPinsp}
              onChange={(v) => setVentilator({ ventPinsp: v })}
            />
          )}
          <SliderRow
            label="PEEP"
            unit="cm H₂O"
            min={0}
            max={20}
            step={1}
            disabled={!ventReady}
            value={s.ventPEEP}
            onChange={(v) => setVentilator({ ventPEEP: v })}
          />
          <SliderRow
            label="I:E ratio (1 : x)"
            unit=""
            min={1}
            max={4}
            step={0.5}
            disabled={!ventReady}
            value={s.ventIE}
            onChange={(v) => setVentilator({ ventIE: v })}
          />
          <SliderRow
            label="FiO₂"
            unit="%"
            min={21}
            max={100}
            step={1}
            disabled={!ventReady}
            value={Math.round(s.fio2 * 100)}
            onChange={(v) => setFio2(v / 100)}
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3 text-xs">
          <Stat label="MV (calc)" value={minuteVentilation != null ? `${minuteVentilation} L/min` : '—'} />
          <Stat label="PIP" value={`${Math.round(s.peakPressure)} cm H₂O`} alert={s.peakPressure > 35} />
          <Stat label="EtCO₂" value={`${Math.round(s.etco2)} mmHg`} />
          <Stat label="SpO₂" value={`${Math.round(s.spo2)} %`} alert={s.spo2 < 92} />
        </div>

        <div className="flex items-center gap-2 mt-3">
          <button
            onClick={() => performAirwayAction(s.isVentilating ? 'stop_vent' : 'start_vent')}
            disabled={!ventReady}
            className={`or-focus h-9 px-4 rounded-md text-[13px] font-semibold border transition-colors
              ${s.isVentilating
                ? 'border-danger text-danger bg-surface hover:bg-danger-soft'
                : 'border-accent bg-accent text-white hover:bg-accent-dark'}
              disabled:opacity-45 disabled:cursor-not-allowed`}
          >
            {s.isVentilating ? 'Stop ventilation' : 'Start ventilation'}
          </button>
          {s.isVentilating && <span className="text-[13px] text-ok font-semibold">● Active</span>}
        </div>
      </Section>

      {/* --- Inhalation Agents ----------------------------------------- */}
      <Section title="Vaporizers" icon={<Wind size={12} />}>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <AgentDial
            label="Sevoflurane"
            color="#E8C400"
            macHint="MAC 2.0%"
            value={s.etSevoflurane}
            min={0}
            max={8}
            step={0.1}
            disabled={!ventReady}
            onChange={(v) => setInhalationAgent('sevoflurane', v)}
          />
          <AgentDial
            label="Isoflurane"
            color="#8E4EC6"
            macHint="MAC 1.2%"
            value={s.etIsoflurane}
            min={0}
            max={5}
            step={0.1}
            disabled={!ventReady}
            onChange={(v) => setInhalationAgent('isoflurane', v)}
          />
          <AgentDial
            label="Desflurane"
            color="#1D6FD1"
            macHint="MAC 6.0% — heated vaporizer"
            value={s.etDesflurane}
            min={0}
            max={12}
            step={0.5}
            disabled={!ventReady}
            onChange={(v) => setInhalationAgent('desflurane', v)}
          />
          <AgentDial
            label="Nitrous oxide (N₂O)"
            color="#5AA9E6"
            macHint="MAC 104% — adjunct only"
            value={s.etN2O}
            min={0}
            max={70}
            step={5}
            disabled={!ventReady}
            onChange={(v) => setInhalationAgent('n2o', v)}
          />
        </div>
        <div className="mt-2 text-xs text-ink-3">
          Total inspired MAC ≈ <span className="font-semibold text-ink">
            {(s.etSevoflurane / 2 + s.etIsoflurane / 1.2 + s.etDesflurane / 6 + s.etN2O / 104).toFixed(2)}
          </span>
          {' '}— surgical anaesthesia targets ~1.0–1.3 MAC.
        </div>
      </Section>
    </div>
  );
}

function Section({
  title,
  icon,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-line bg-surface p-3">
      <h3 className="text-sm font-semibold text-ink mb-2.5 flex items-center gap-1.5">
        <span className="text-accent">{icon}</span>
        {title}
      </h3>
      {children}
    </div>
  );
}

// `color` is the agent's vaporizer colour.
function AgentDial({
  label,
  color,
  macHint,
  value,
  min,
  max,
  step,
  onChange,
  disabled,
}: {
  label: string;
  color: string;
  macHint: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  disabled?: boolean;
}) {
  const pct = max > min ? (value / max) * 100 : 0;
  return (
    <div className={`rounded-md border border-line border-l-4 bg-sunken p-2.5 ${disabled ? 'opacity-50' : ''}`} style={{ borderLeftColor: color }}>
      <div className="flex items-baseline justify-between">
        <div>
          <div className="text-sm font-semibold text-ink">{label}</div>
          <div className="text-xs text-ink-3">{macHint}</div>
        </div>
        <div className="font-monitor text-lg text-ink">
          {value.toFixed(1)}<span className="text-xs ml-0.5">%</span>
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="or-slider w-full mt-2"
        style={{ ['--accent' as string]: '#0A6C7D', ['--fill' as string]: `${pct}%` }}
      />
      <div className="flex justify-between text-xs text-ink-3 mt-1">
        <span>OFF</span>
        <span>{max}%</span>
      </div>
    </div>
  );
}

function Stat({ label, value, alert }: { label: string; value: string; alert?: boolean }) {
  return (
    <div className="rounded-md border border-line px-2 py-1.5 bg-sunken">
      <div className="text-xs text-ink-3">{label}</div>
      <div className={`text-sm font-semibold tabular-nums ${alert ? 'text-danger' : 'text-ink'}`}>
        {value}
      </div>
    </div>
  );
}
