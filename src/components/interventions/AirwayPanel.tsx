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
  { id: 'preoxygenate', label: 'Pre-Oxygenate', sublabel: '100% O2 × 3 min', icon: <Wind size={12} /> },
  { id: 'mask_ventilate', label: 'Bag-Mask Ventilate', sublabel: 'BVM / CPAP', icon: <Wind size={12} /> },
  { id: 'intubate', label: 'Intubate', sublabel: 'Direct laryngoscopy', icon: <Wind size={12} />, disabled: (s) => s.isIntubated },
  { id: 'extubate', label: 'Extubate', sublabel: 'Remove ETT', disabled: (s) => !s.isIntubated },
  { id: 'remove_mask', label: 'Remove Mask', disabled: (s) => !s.isMasked },
  { id: 'surgical_airway', label: 'Surgical Airway', sublabel: 'Cricothyrotomy', urgent: true, icon: <AlertTriangle size={12} /> },
  { id: 'needle_decompression', label: 'Needle Decompress', sublabel: '14g × 2nd ICS MCL', urgent: true },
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
        <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
          <Wind size={12} className="text-emerald-400" />
          Airway Management
        </h3>
        <div className="grid grid-cols-2 gap-1.5">
          {AIRWAY_ACTIONS.map((action) => {
            const isDisabled = action.disabled?.(patientState) ?? false;
            return (
              <button
                key={action.id}
                onClick={() => !isDisabled && handleAction(action.id)}
                disabled={isDisabled}
                className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-left transition-all text-xs
                  ${action.urgent
                    ? 'border-red-500/30 bg-red-950/30 text-red-200 hover:bg-red-950/50 font-semibold'
                    : 'border-white/10 bg-white/[0.03] text-gray-300 hover:bg-white/[0.06] hover:border-white/20'
                  }
                  disabled:opacity-30 disabled:cursor-not-allowed`}
              >
                {action.icon && <span className="flex-shrink-0">{action.icon}</span>}
                <div>
                  <div className="font-medium leading-tight">{action.label}</div>
                  {action.sublabel && <div className="text-xs opacity-60">{action.sublabel}</div>}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Resuscitation */}
      <div>
        <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
          <Zap size={12} className="text-red-400" />
          Resuscitation
        </h3>
        <div className="grid grid-cols-3 gap-1.5">
          {RESUS_ACTIONS.map((action) => (
            <button
              key={action.id}
              onClick={() => handleAction(action.id)}
              className="flex flex-col items-center gap-0.5 px-2 py-2.5 rounded-lg border border-red-500/30 bg-red-950/30 text-red-200 hover:bg-red-950/50 transition-colors text-center"
            >
              {action.icon}
              <span className="text-xs font-bold leading-tight">{action.label}</span>
              {action.sublabel && <span className="text-xs opacity-60" style={{ fontSize: 10 }}>{action.sublabel}</span>}
            </button>
          ))}
        </div>
      </div>

      {/* Positioning */}
      <div>
        <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Positioning</h3>
        <div className="grid grid-cols-3 gap-1.5">
          {['Supine', 'Left Lateral', 'Prone', 'Trendelenburg', 'Reverse Trend.', 'Lithotomy'].map((pos) => (
            <button
              key={pos}
              onClick={() => logAction('positioning', `Patient positioned: ${pos}`)}
              className="py-1.5 px-2 border border-white/10 bg-white/[0.02] rounded text-xs text-gray-400 hover:bg-white/[0.06] hover:border-white/20 hover:text-gray-200 transition-colors"
            >
              {pos}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
