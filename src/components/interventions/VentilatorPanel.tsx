import { Gauge, Wind, Activity, AlertTriangle } from 'lucide-react';
import { useSim } from '../../context/SimulationContext';
import { VentMode } from '../../types';
import { DarkSlider } from './controls';

const MODES: { id: VentMode; label: string; sub: string }[] = [
  { id: 'VC', label: 'VC', sub: 'Volume Control' },
  { id: 'PC', label: 'PC', sub: 'Pressure Control' },
  { id: 'PSV', label: 'PSV', sub: 'Pressure Support' },
  { id: 'SIMV', label: 'SIMV', sub: 'Synchronized IMV' },
];

export default function VentilatorPanel() {
  const { patientState: s, setVentilator, setFio2, setInhalationAgent, performAirwayAction } = useSim();

  const ventReady = s.isIntubated;
  const minuteVentilation =
    s.ventMode === 'VC' ? Math.round((s.ventRR * s.ventTV) / 100) / 10 : null; // L/min, 1 dp

  return (
    <div className="p-3 space-y-4 bg-[#0A1212] min-h-full">
      {!ventReady && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-950/30 p-3 text-amber-200 text-xs flex items-start gap-2">
          <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
          <div>
            <div className="font-bold">Patient is not intubated.</div>
            <div className="opacity-80">
              Mechanical ventilator settings are inactive until an ETT or supraglottic airway
              is in place. Intubate from the Airway tab first.
            </div>
          </div>
        </div>
      )}

      {/* --- Mode selector ----------------------------------------------- */}
      <Section title="Ventilation Mode" icon={<Gauge size={12} />}>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {MODES.map((m) => (
            <button
              key={m.id}
              disabled={!ventReady}
              onClick={() => setVentilator({ ventMode: m.id })}
              className={`px-2 py-2 rounded-lg border text-left transition-all
                ${s.ventMode === m.id
                  ? 'border-sky-400 bg-sky-500/10 text-sky-200 shadow-[0_0_0_1px_rgba(56,189,248,0.3)]'
                  : 'border-white/10 bg-white/[0.03] text-gray-300 hover:border-white/20'}
                disabled:opacity-30 disabled:cursor-not-allowed`}
            >
              <div className="text-sm font-bold leading-tight">{m.label}</div>
              <div className="text-xs opacity-70">{m.sub}</div>
            </button>
          ))}
        </div>
      </Section>

      {/* --- Vent settings ---------------------------------------------- */}
      <Section title="Ventilator Settings" icon={<Activity size={12} />}>
        <div className="grid grid-cols-2 gap-3">
          <DarkSlider
            label="Respiratory Rate"
            unit="/min"
            min={4}
            max={40}
            step={1}
            disabled={!ventReady}
            value={s.ventRR}
            onChange={(v) => setVentilator({ ventRR: v })}
          />
          {(s.ventMode === 'VC' || s.ventMode === 'SIMV') && (
            <DarkSlider
              label="Tidal Volume"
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
            <DarkSlider
              label="Inspiratory Pressure"
              unit="cm H₂O"
              min={5}
              max={40}
              step={1}
              disabled={!ventReady}
              value={s.ventPinsp}
              onChange={(v) => setVentilator({ ventPinsp: v })}
            />
          )}
          <DarkSlider
            label="PEEP"
            unit="cm H₂O"
            min={0}
            max={20}
            step={1}
            disabled={!ventReady}
            value={s.ventPEEP}
            onChange={(v) => setVentilator({ ventPEEP: v })}
          />
          <DarkSlider
            label="I:E Ratio (1 : x)"
            unit=""
            min={1}
            max={4}
            step={0.5}
            disabled={!ventReady}
            value={s.ventIE}
            onChange={(v) => setVentilator({ ventIE: v })}
          />
          <DarkSlider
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
          <Stat label="ETCO₂" value={`${Math.round(s.etco2)} mmHg`} />
          <Stat label="SpO₂" value={`${Math.round(s.spo2)} %`} alert={s.spo2 < 92} />
        </div>

        <div className="flex items-center gap-2 mt-3">
          <button
            onClick={() => performAirwayAction(s.isVentilating ? 'stop_vent' : 'start_vent')}
            disabled={!ventReady}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors
              ${s.isVentilating
                ? 'border-red-500/30 bg-red-950/30 text-red-200 hover:bg-red-950/50'
                : 'border-emerald-400/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'}
              disabled:opacity-30 disabled:cursor-not-allowed`}
          >
            {s.isVentilating ? 'Stop Ventilation' : 'Start Ventilation'}
          </button>
          {s.isVentilating && <span className="text-xs text-emerald-400 font-semibold">● Active</span>}
        </div>
      </Section>

      {/* --- Inhalation Agents ----------------------------------------- */}
      <Section title="Inhalation Agents (Vaporizer)" icon={<Wind size={12} />}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <AgentDial
            label="Sevoflurane"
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
            macHint="MAC 6.0% — heated vaporizer"
            value={s.etDesflurane}
            min={0}
            max={12}
            step={0.5}
            disabled={!ventReady}
            onChange={(v) => setInhalationAgent('desflurane', v)}
          />
          <AgentDial
            label="Nitrous Oxide (N₂O)"
            macHint="MAC 104% — adjunct only"
            value={s.etN2O}
            min={0}
            max={70}
            step={5}
            disabled={!ventReady}
            onChange={(v) => setInhalationAgent('n2o', v)}
          />
        </div>
        <div className="mt-2 text-xs text-gray-500">
          Total inspired MAC ≈ <span className="font-semibold text-gray-300">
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
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
      <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
        <span className="text-emerald-400">{icon}</span>
        {title}
      </h3>
      {children}
    </div>
  );
}

function AgentDial({
  label,
  macHint,
  value,
  min,
  max,
  step,
  onChange,
  disabled,
}: {
  label: string;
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
    <div className={`rounded-lg border border-emerald-500/25 bg-emerald-950/25 p-2.5 ${disabled ? 'opacity-50' : ''}`}>
      <div className="flex items-baseline justify-between">
        <div>
          <div className="text-sm font-semibold text-emerald-200">{label}</div>
          <div className="text-xs text-emerald-400/70">{macHint}</div>
        </div>
        <div className="font-mono text-lg text-emerald-200 font-bold">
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
        style={{ ['--accent' as string]: '#34d399', ['--fill' as string]: `${pct}%` }}
      />
      <div className="flex justify-between text-xs text-emerald-400/60 mt-1">
        <span>OFF</span>
        <span>{max}%</span>
      </div>
    </div>
  );
}

function Stat({ label, value, alert }: { label: string; value: string; alert?: boolean }) {
  return (
    <div className="rounded-lg border border-white/10 px-2 py-1.5 bg-white/[0.03]">
      <div className="text-xs text-gray-500">{label}</div>
      <div className={`text-sm font-mono font-bold ${alert ? 'text-red-400' : 'text-gray-200'}`}>
        {value}
      </div>
    </div>
  );
}
