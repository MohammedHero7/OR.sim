import React from 'react';
import { Wind, Zap, AlertTriangle, RotateCcw } from 'lucide-react';
import { useSim } from '../../context/SimulationContext';

interface ActionBtn {
  id: string;
  label: string;
  sublabel?: string;
  icon?: React.ReactNode;
  urgent?: boolean;
  disabled?: (s: ReturnType<typeof useSim>['patientState']) => boolean;
}

const AIRWAY_ACTIONS: ActionBtn[] = [
  { id: 'preoxygenate', label: 'Pre-oxygenate', sublabel: '100% O₂ × 3 min', icon: <Wind size={12} /> },
  { id: 'mask_ventilate', label: 'Bag-mask ventilate', sublabel: 'BVM / CPAP', icon: <Wind size={12} /> },
  { id: 'intubate', label: 'Intubate', sublabel: 'Direct laryngoscopy', icon: <Wind size={12} />, disabled: (s) => s.isIntubated },
  { id: 'extubate', label: 'Extubate', sublabel: 'Remove ETT', disabled: (s) => !s.isIntubated },
  { id: 'remove_mask', label: 'Remove mask', disabled: (s) => !s.isMasked },
  { id: 'surgical_airway', label: 'Surgical airway', sublabel: 'Cricothyrotomy', urgent: true, icon: <AlertTriangle size={12} /> },
  { id: 'needle_decompression', label: 'Needle decompress', sublabel: '14g × 2nd ICS MCL', urgent: true },
];

const RESUS_ACTIONS: ActionBtn[] = [
  { id: 'cpr', label: 'CPR', sublabel: '100/min compressions', urgent: true, icon: <RotateCcw size={12} /> },
  { id: 'defibrillate', label: 'Defibrillate', sublabel: '200J biphasic', urgent: true, icon: <Zap size={12} /> },
  { id: 'cardiovert', label: 'Cardiovert', sublabel: 'Sync 100J', urgent: true, icon: <Zap size={12} /> },
];

export default function AirwayPanel() {
  const { patientState, performAirwayAction, logAction } = useSim();

  const handleAction = (id: string) => {
    if (id === 'cpr' || id === 'defibrillate' || id === 'cardiovert') {
      performAirwayAction(id);
    } else {
      performAirwayAction(id);
    }
  };

  return (
    <div className="space-y-4">
      {/* Airway controls */}
      <div>
        <h3 className="text-sm font-semibold text-ink mb-2 flex items-center gap-1.5">
          <Wind size={12} className="text-accent" />
          Airway
        </h3>
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-2">
          {AIRWAY_ACTIONS.map((action) => {
            const isDisabled = action.disabled?.(patientState) ?? false;
            return (
              <button
                key={action.id}
                onClick={() => !isDisabled && handleAction(action.id)}
                disabled={isDisabled}
                className={`or-focus flex min-h-[48px] items-center gap-2 px-3 py-2 rounded-md border text-left transition-colors text-[13px]
                  ${action.urgent
                    ? 'border-danger/40 bg-danger-soft text-danger hover:border-danger'
                    : 'border-line-strong bg-surface text-ink hover:border-accent hover:bg-accent-soft'
                  }
                  disabled:opacity-45 disabled:pointer-events-none`}
              >
                {action.icon && <span className="flex-shrink-0">{action.icon}</span>}
                <div>
                  <div className="font-semibold leading-tight">{action.label}</div>
                  {action.sublabel && <div className="text-xs opacity-80">{action.sublabel}</div>}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Resuscitation */}
      <div>
        <h3 className="text-sm font-semibold text-ink mb-2 flex items-center gap-1.5">
          <Zap size={12} className="text-danger" />
          Resuscitation
        </h3>
        <div className="grid grid-cols-3 gap-2">
          {RESUS_ACTIONS.map((action) => (
            <button
              key={action.id}
              onClick={() => handleAction(action.id)}
              className="or-focus flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-2 py-2 rounded-md bg-danger text-white hover:bg-danger-dark transition-colors text-center"
            >
              {action.icon}
              <span className="text-sm font-bold leading-tight">{action.label}</span>
              {action.sublabel && <span className="text-xs opacity-90">{action.sublabel}</span>}
            </button>
          ))}
        </div>
      </div>

      {/* Positioning */}
      <div>
        <h3 className="text-sm font-semibold text-ink mb-2 flex items-center gap-1.5">Positioning</h3>
        <div className="grid grid-cols-3 xl:grid-cols-6 gap-2">
          {['Supine', 'Left Lateral', 'Prone', 'Trendelenburg', 'Reverse Trend.', 'Lithotomy'].map((pos) => (
            <button
              key={pos}
              onClick={() => logAction('positioning', `Patient positioned: ${pos}`)}
              className="or-focus min-h-[40px] px-2 border border-line-strong bg-surface rounded-md text-[13px] text-ink-2 hover:border-accent hover:bg-accent-soft hover:text-ink transition-colors"
            >
              {pos}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
