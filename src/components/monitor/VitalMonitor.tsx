import React, { useState } from 'react';
import { Activity, Wind, Heart, Zap, Brain, Radio } from 'lucide-react';
import { useSim } from '../../context/SimulationContext';
import { getAlertLevel, getRhythmLabel } from '../../engine/physiologyEngine';
import ECGCanvas from '../waveforms/ECGCanvas';
import SpO2Canvas from '../waveforms/SpO2Canvas';
import EtCO2Canvas from '../waveforms/EtCO2Canvas';
import ABPCanvas from '../waveforms/ABPCanvas';

interface ModuleSetup {
  abp: boolean;
  bis: boolean;
  tof: boolean;
}

export default function VitalMonitor() {
  const { patientState, nibpCycling, cycleNIBP } = useSim();
  const s = patientState;
  const alertLevel = getAlertLevel(s);
  const [modules, setModules] = useState<ModuleSetup>({ abp: true, bis: true, tof: false });
  const [showModuleMenu, setShowModuleMenu] = useState(false);

  const isCritical = alertLevel === 'critical';
  const isWarning = alertLevel === 'warning';

  const headerBg = isCritical
    ? 'bg-red-900/40 border-red-500'
    : isWarning
    ? 'bg-yellow-900/30 border-yellow-500'
    : 'border-gray-700';

  return (
    <div className="h-full bg-black flex flex-col font-mono text-white overflow-hidden">
      {/* Monitor header */}
      <div className={`flex items-center justify-between px-3 py-1 border-b ${headerBg} bg-gray-900/60`}>
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${isCritical ? 'bg-red-500 animate-pulse' : isWarning ? 'bg-yellow-400 animate-pulse' : 'bg-green-500'}`} />
          <span className="text-xs text-gray-400 uppercase tracking-widest">Patient Monitor</span>
          <span className={`text-xs font-bold px-2 py-0.5 rounded ${isCritical ? 'bg-red-700 text-red-100 animate-pulse' : isWarning ? 'bg-yellow-700 text-yellow-100' : 'bg-green-900 text-green-400'}`}>
            {isCritical ? '!!! CRITICAL !!!' : isWarning ? 'WARNING' : 'STABLE'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-500">
            Temp: <span className={`font-bold ${s.temp > 38.5 ? 'text-red-400' : 'text-gray-300'}`}>{s.temp.toFixed(1)}°C</span>
          </span>
          <button
            onClick={() => setShowModuleMenu(!showModuleMenu)}
            className="text-xs text-gray-400 hover:text-white px-2 py-1 border border-gray-700 rounded hover:border-gray-500 transition-colors"
          >
            Module Setup
          </button>
        </div>
      </div>

      {/* Module Setup Dropdown */}
      {showModuleMenu && (
        <div className="absolute right-4 top-16 z-50 bg-gray-900 border border-gray-600 rounded-lg shadow-2xl p-3 w-48">
          <p className="text-xs text-gray-400 mb-2 font-semibold uppercase">Optional Modules</p>
          {(['abp', 'bis', 'tof'] as const).map((mod) => (
            <label key={mod} className="flex items-center gap-2 cursor-pointer py-1 hover:text-white text-gray-300 text-xs">
              <input
                type="checkbox"
                checked={modules[mod]}
                onChange={() => setModules((prev) => ({ ...prev, [mod]: !prev[mod] }))}
                className="accent-green-400"
              />
              {mod.toUpperCase()} {mod === 'abp' ? '(Arterial Line)' : mod === 'bis' ? '(BIS Monitor)' : '(TOF Nerve Stim)'}
            </label>
          ))}
          <button onClick={() => setShowModuleMenu(false)} className="mt-2 text-xs text-gray-500 hover:text-gray-300 w-full text-right">Close</button>
        </div>
      )}

      {/* ECG Row */}
      <div className="flex-shrink-0 border-b border-gray-800/60">
        <div className="flex items-stretch">
          <div className="flex-1 px-2 pt-1 pb-0">
            <div className="flex items-center gap-1 mb-0.5">
              <Activity size={10} className="text-green-400" />
              <span className="text-green-400 text-xs font-bold tracking-widest">ECG II / V5</span>
              <span className={`ml-2 text-xs px-1.5 rounded font-bold ${
                s.rhythm === 'vfib' || s.rhythm === 'asystole' ? 'bg-red-700 text-white animate-pulse' :
                s.rhythm !== 'nsr' ? 'bg-yellow-800 text-yellow-300' :
                'text-green-600'
              }`}>{getRhythmLabel(s.rhythm)}</span>
              {s.stSegment > 2 && (
                <span className="text-xs bg-red-700 text-white px-1 rounded animate-pulse ml-1">ST+{s.stSegment}mm</span>
              )}
            </div>
            <div style={{ height: 72 }}>
              <ECGCanvas hr={s.hr} rhythm={s.rhythm} stSegment={s.stSegment} width={520} height={72} />
            </div>
          </div>
          <div className="w-28 flex flex-col items-end justify-center pr-3 gap-0.5">
            <span className={`font-black leading-none ${s.rhythm === 'vfib' || s.rhythm === 'asystole' ? 'text-red-500 animate-pulse' : s.hr < 50 || s.hr > 120 ? 'text-yellow-400' : 'text-green-400'}`}
              style={{ fontSize: 44 }}>
              {s.rhythm === 'vfib' || s.rhythm === 'asystole' ? '---' : s.hr}
            </span>
            <span className="text-green-600 text-xs">bpm</span>
            <span className="text-green-700 text-xs">HR</span>
          </div>
        </div>
      </div>

      {/* SpO2 Row */}
      <div className="flex-shrink-0 border-b border-gray-800/60">
        <div className="flex items-stretch">
          <div className="flex-1 px-2 pt-1 pb-0">
            <div className="flex items-center gap-1 mb-0.5">
              <Heart size={10} className="text-cyan-400" />
              <span className="text-cyan-400 text-xs font-bold tracking-widest">PLETH / SpO2</span>
            </div>
            <div style={{ height: 60 }}>
              <SpO2Canvas spo2={s.spo2} hr={s.hr} isApneic={s.isApneic} width={520} height={60} />
            </div>
          </div>
          <div className="w-28 flex flex-col items-end justify-center pr-3 gap-0.5">
            <span className={`font-black leading-none ${s.spo2 < 90 ? 'text-red-500 animate-pulse' : s.spo2 < 95 ? 'text-yellow-400' : 'text-cyan-400'}`}
              style={{ fontSize: 40 }}>
              {s.spo2 < 1 ? '---' : s.spo2}
            </span>
            <span className="text-cyan-600 text-xs">%</span>
            <span className="text-cyan-700 text-xs">SpO2</span>
          </div>
        </div>
      </div>

      {/* EtCO2 Row */}
      <div className="flex-shrink-0 border-b border-gray-800/60">
        <div className="flex items-stretch">
          <div className="flex-1 px-2 pt-1 pb-0">
            <div className="flex items-center gap-1 mb-0.5">
              <Wind size={10} className="text-yellow-400" />
              <span className="text-yellow-400 text-xs font-bold tracking-widest">CAPNO / EtCO2</span>
              {s.etco2 > 55 && <span className="text-xs bg-red-700 text-white px-1 rounded ml-1 animate-pulse">HIGH</span>}
            </div>
            <div style={{ height: 60 }}>
              <EtCO2Canvas
                etco2={s.etco2}
                rr={s.rr}
                isApneic={s.isApneic}
                isIntubated={s.isIntubated}
                isMasked={s.isMasked}
                width={520}
                height={60}
              />
            </div>
          </div>
          <div className="w-28 flex flex-col items-end justify-center pr-3 gap-0.5">
            <span className={`font-black leading-none ${s.etco2 > 55 || s.etco2 < 25 && s.etco2 > 0 ? 'text-red-400 animate-pulse' : 'text-yellow-400'}`}
              style={{ fontSize: 40 }}>
              {s.etco2 === 0 ? '---' : s.etco2}
            </span>
            <span className="text-yellow-600 text-xs">mmHg</span>
            <span className="text-yellow-600 text-xs">RR <span className="text-yellow-400 font-bold">{s.rr}</span></span>
          </div>
        </div>
      </div>

      {/* NIBP Row */}
      <div className="flex-shrink-0 border-b border-gray-800/60 px-3 py-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Radio size={10} className="text-gray-300" />
            <span className="text-gray-400 text-xs font-bold tracking-widest">NIBP</span>
            {nibpCycling && (
              <span className="text-xs text-gray-500 animate-pulse">cycling...</span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className={`font-black leading-none ${s.bpSys < 80 ? 'text-red-400 animate-pulse' : s.bpSys > 160 ? 'text-yellow-400' : 'text-white'}`}
                style={{ fontSize: 32 }}>
                {s.bpSys}/{s.bpDia}
              </div>
              <div className="text-gray-500 text-xs">(MAP {s.map})</div>
            </div>
            <button
              onClick={cycleNIBP}
              disabled={nibpCycling}
              className="text-xs px-2 py-1 border border-gray-600 text-gray-400 rounded hover:border-gray-400 hover:text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Cycle NIBP
            </button>
          </div>
        </div>
      </div>

      {/* ABP Row (optional) */}
      {modules.abp && (
        <div className="flex-shrink-0 border-b border-gray-800/60">
          <div className="flex items-stretch">
            <div className="flex-1 px-2 pt-1 pb-0">
              <div className="flex items-center gap-1 mb-0.5">
                <Zap size={10} className="text-red-400" />
                <span className="text-red-400 text-xs font-bold tracking-widest">ART LINE / ABP</span>
              </div>
              <div style={{ height: 52 }}>
                <ABPCanvas bpSys={s.bpSys} bpDia={s.bpDia} hr={s.hr} width={520} height={52} />
              </div>
            </div>
            <div className="w-28 flex flex-col items-end justify-center pr-3">
              <span className="text-red-400 font-black leading-none" style={{ fontSize: 24 }}>
                {s.bpSys}/{s.bpDia}
              </span>
              <span className="text-red-700 text-xs">(MAP {s.map})</span>
            </div>
          </div>
        </div>
      )}

      {/* BIS Row (optional) */}
      {modules.bis && (
        <div className="flex-shrink-0 border-b border-gray-800/60 px-3 py-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Brain size={10} className="text-white" />
              <span className="text-gray-300 text-xs font-bold tracking-widest">BIS</span>
              <span className="text-xs text-gray-500">
                {s.bis <= 40 ? 'Deep Anesthesia' : s.bis <= 60 ? 'General Anesthesia' : s.bis <= 80 ? 'Light Sedation' : 'Awake'}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-32 bg-gray-800 rounded-full h-2">
                <div
                  className="h-2 rounded-full transition-all duration-500"
                  style={{
                    width: `${s.bis}%`,
                    background: s.bis < 40 ? '#6b7280' : s.bis <= 60 ? '#22c55e' : s.bis <= 80 ? '#eab308' : '#ef4444',
                  }}
                />
              </div>
              <span className={`font-black text-2xl ${s.bis < 40 ? 'text-gray-400' : s.bis <= 60 ? 'text-white' : 'text-yellow-400'}`}>
                {Math.round(s.bis)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* TOF Row (optional) */}
      {modules.tof && (
        <div className="flex-shrink-0 border-b border-gray-800/60 px-3 py-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold tracking-widest" style={{ color: '#9b59b6' }}>TOF</span>
              <span className="text-xs text-gray-500">Train of Four</span>
            </div>
            <div className="flex items-center gap-2">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="w-6 h-8 rounded transition-all duration-300"
                  style={{
                    background: i < s.tof ? '#9b59b6' : '#1f1f2e',
                    border: '1px solid',
                    borderColor: i < s.tof ? '#9b59b6' : '#3f3f5e',
                    boxShadow: i < s.tof ? '0 0 6px #9b59b6' : 'none',
                  }}
                />
              ))}
              <span style={{ color: '#9b59b6' }} className="font-black text-lg ml-1">{s.tof}/4</span>
            </div>
          </div>
        </div>
      )}

      {/* Airway Status Bar */}
      <div className="mt-auto px-3 py-2 bg-gray-900/80 border-t border-gray-800 flex items-center gap-3 flex-wrap">
        <StatusBadge label="Airway" value={s.isIntubated ? 'INTUBATED' : s.isMasked ? 'MASK VENT' : 'NATURAL'} color={s.isIntubated ? 'green' : s.isMasked ? 'blue' : 'gray'} />
        <StatusBadge label="Breathing" value={s.isApneic ? 'APNEIC' : `RR ${s.rr}`} color={s.isApneic ? 'red' : 'green'} />
        <StatusBadge label="Paralysis" value={s.isParalyzed ? 'PARALYZED' : 'INTACT'} color={s.isParalyzed ? 'yellow' : 'gray'} />
        {s.fasciculations && <StatusBadge label="" value="FASCICULATIONS" color="orange" />}
        {s.seizures && <StatusBadge label="" value="SEIZURE ACTIVITY" color="red" />}
      </div>
    </div>
  );
}

function StatusBadge({ label, value, color }: { label: string; value: string; color: string }) {
  const colorMap: Record<string, string> = {
    green: 'text-green-400 border-green-800 bg-green-950/50',
    red: 'text-red-400 border-red-800 bg-red-950/50 animate-pulse',
    yellow: 'text-yellow-400 border-yellow-800 bg-yellow-950/50',
    blue: 'text-blue-400 border-blue-800 bg-blue-950/50',
    gray: 'text-gray-400 border-gray-700 bg-gray-900/50',
    orange: 'text-orange-400 border-orange-800 bg-orange-950/50 animate-pulse',
  };
  return (
    <div className={`text-xs px-2 py-0.5 border rounded ${colorMap[color]}`}>
      {label && <span className="text-gray-600 mr-1">{label}:</span>}{value}
    </div>
  );
}
