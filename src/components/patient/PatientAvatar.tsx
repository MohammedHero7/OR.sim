import React from 'react';
import { useSim } from '../../context/SimulationContext';

export default function PatientAvatar() {
  const { patientState: s, selectedScenario } = useSim();

  const isConscious = s.bis > 70 && !s.isArrested;
  const isCriticallyIll = s.spo2 < 88 || s.bpSys < 70 || s.isArrested;
  const isMildlyUnwell = s.spo2 < 95 || s.bpSys < 90;
  const cyanosisIntensity = Math.min(1, s.cyanosis);

  // Skin color based on SpO2 and perfusion
  const skinR = Math.round(210 - cyanosisIntensity * 80);
  const skinG = Math.round(170 - cyanosisIntensity * 100);
  const skinB = Math.round(140 + cyanosisIntensity * 100);
  const skinColor = `rgb(${skinR},${skinG},${skinB})`;

  const lipR = Math.round(180 - cyanosisIntensity * 120);
  const lipG = Math.round(80 - cyanosisIntensity * 60);
  const lipB = Math.round(80 + cyanosisIntensity * 150);
  const lipColor = `rgb(${lipR},${lipG},${lipB})`;

  return (
    <div className="h-full flex flex-col bg-gray-50 border-r border-gray-200">
      {/* Header */}
      <div className="px-4 py-3 border-b border-gray-200 bg-white">
        <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wider">Patient Status</h2>
        {selectedScenario && (
          <p className="text-xs text-gray-500 mt-0.5">{selectedScenario.patientInfo.name} · {selectedScenario.patientInfo.age}yo · {selectedScenario.patientInfo.weight}kg</p>
        )}
      </div>

      {/* Avatar */}
      <div className="flex-1 flex items-center justify-center p-4">
        <div className="relative">
          <svg viewBox="0 0 160 280" width="140" height="245" className="drop-shadow-lg">
            {/* Body */}
            <ellipse cx="80" cy="195" rx="42" ry="65" fill={skinColor} />

            {/* Chest rise animation when breathing */}
            <ellipse
              cx="80"
              cy="168"
              rx="35"
              ry="28"
              fill={skinColor}
              style={{
                animation: !s.isApneic && !s.isArrested
                  ? `chestRise ${Math.max(1.2, 60 / s.rr)}s ease-in-out infinite`
                  : 'none',
                transformOrigin: '80px 168px',
              }}
            />

            {/* Arms */}
            <ellipse cx="118" cy="195" rx="14" ry="40" fill={skinColor} transform="rotate(8, 118, 195)" />
            <ellipse cx="42" cy="195" rx="14" ry="40" fill={skinColor} transform="rotate(-8, 42, 195)" />

            {/* Head */}
            <ellipse cx="80" cy="78" rx="38" ry="44" fill={skinColor} />

            {/* Hair */}
            <ellipse cx="80" cy="45" rx="38" ry="18" fill="#4a3728" />
            <rect x="42" y="40" width="76" height="16" fill="#4a3728" />

            {/* Eyes */}
            {isConscious ? (
              <>
                {/* Open eyes */}
                <ellipse cx="63" cy="76" rx="9" ry="7" fill="white" />
                <ellipse cx="97" cy="76" rx="9" ry="7" fill="white" />
                <circle cx="64" cy="76" r="4.5" fill="#2c4a8c" />
                <circle cx="98" cy="76" r="4.5" fill="#2c4a8c" />
                <circle cx="65.5" cy="74.5" r="1.5" fill="white" />
                <circle cx="99.5" cy="74.5" r="1.5" fill="white" />
                {/* Eyelids */}
                <path d="M54 72 Q63 67 72 72" fill="none" stroke="#4a3728" strokeWidth="2" />
                <path d="M88 72 Q97 67 106 72" fill="none" stroke="#4a3728" strokeWidth="2" />
              </>
            ) : (
              <>
                {/* Closed eyes */}
                <path d="M54 76 Q63 82 72 76" fill={skinColor} stroke="#a07060" strokeWidth="1.5" />
                <path d="M88 76 Q97 82 106 76" fill={skinColor} stroke="#a07060" strokeWidth="1.5" />
                {/* Eyelashes */}
                <line x1="57" y1="77" x2="55" y2="73" stroke="#4a3728" strokeWidth="1" />
                <line x1="63" y1="79" x2="62" y2="75" stroke="#4a3728" strokeWidth="1" />
                <line x1="69" y1="77" x2="70" y2="73" stroke="#4a3728" strokeWidth="1" />
                <line x1="91" y1="77" x2="89" y2="73" stroke="#4a3728" strokeWidth="1" />
                <line x1="97" y1="79" x2="96" y2="75" stroke="#4a3728" strokeWidth="1" />
                <line x1="103" y1="77" x2="104" y2="73" stroke="#4a3728" strokeWidth="1" />
              </>
            )}

            {/* Nose */}
            <path d="M77 88 Q80 96 83 88" fill="none" stroke="#a07060" strokeWidth="1.5" />
            <ellipse cx="74" cy="94" rx="3" ry="2" fill="none" stroke="#a07060" strokeWidth="1" />
            <ellipse cx="86" cy="94" rx="3" ry="2" fill="none" stroke="#a07060" strokeWidth="1" />

            {/* Mouth / Lips */}
            <path d="M66 104 Q80 112 94 104" fill="none" stroke={lipColor} strokeWidth="2.5" strokeLinecap="round" />
            {/* Upper lip */}
            <path d="M66 104 Q73 100 80 102 Q87 100 94 104" fill="none" stroke={lipColor} strokeWidth="1.5" strokeLinecap="round" />

            {/* Fasciculation twitches */}
            {s.fasciculations && (
              <>
                <line x1="60" y1="190" x2="68" y2="186" stroke="rgba(255,180,0,0.8)" strokeWidth="2"
                  style={{ animation: 'fascic 0.15s steps(1) infinite' }} />
                <line x1="100" y1="185" x2="108" y2="192" stroke="rgba(255,180,0,0.8)" strokeWidth="2"
                  style={{ animation: 'fascic 0.12s steps(1) infinite alternate' }} />
              </>
            )}

            {/* Seizure overlay */}
            {s.seizures && (
              <rect x="0" y="0" width="160" height="280" fill="rgba(255,0,0,0.06)"
                style={{ animation: 'seizureFlash 0.2s steps(1) infinite' }} />
            )}

            {/* Oxygen mask (if masked) */}
            {s.isMasked && (
              <ellipse cx="80" cy="94" rx="30" ry="20" fill="rgba(150,200,255,0.45)" stroke="rgba(100,180,255,0.7)" strokeWidth="2" />
            )}

            {/* ETT tube */}
            {s.isIntubated && (
              <>
                <rect x="75" y="106" width="10" height="35" rx="5" fill="#e8e8e8" stroke="#aaa" strokeWidth="1" />
                <rect x="73" y="138" width="14" height="6" rx="3" fill="#ccc" />
                <line x1="80" y1="144" x2="80" y2="160" stroke="#ccc" strokeWidth="3" />
              </>
            )}

            {/* IV line indicator */}
            <circle cx="128" cy="200" r="4" fill="rgba(200,230,255,0.8)" stroke="#aaa" strokeWidth="1" />
            <line x1="128" y1="196" x2="128" y2="175" stroke="rgba(180,220,255,0.6)" strokeWidth="1.5" />
          </svg>

          <style>{`
            @keyframes chestRise {
              0%, 100% { transform: scaleY(1); }
              40% { transform: scaleY(1.06); }
            }
            @keyframes fascic {
              0% { opacity: 1; transform: translateX(-2px); }
              50% { opacity: 0; transform: translateX(2px); }
              100% { opacity: 1; transform: translateX(0); }
            }
            @keyframes seizureFlash {
              0% { opacity: 1; }
              50% { opacity: 0; }
            }
          `}</style>
        </div>
      </div>

      {/* Status Indicators */}
      <div className="px-3 pb-3 space-y-2">
        {/* SpO2 color bar */}
        <div>
          <div className="flex justify-between text-xs text-gray-500 mb-1">
            <span>SpO2</span>
            <span className={`font-bold ${s.spo2 < 90 ? 'text-red-600' : s.spo2 < 95 ? 'text-yellow-600' : 'text-green-600'}`}>
              {s.spo2}%
            </span>
          </div>
          <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-1000"
              style={{
                width: `${s.spo2}%`,
                background: s.spo2 < 85 ? '#ef4444' : s.spo2 < 95 ? '#eab308' : '#22c55e',
              }}
            />
          </div>
        </div>

        {/* BP indicator */}
        <div className="flex justify-between text-xs">
          <span className="text-gray-500">BP</span>
          <span className={`font-bold ${s.bpSys < 80 ? 'text-red-600' : s.bpSys > 160 ? 'text-yellow-600' : 'text-gray-700'}`}>
            {s.bpSys}/{s.bpDia}
          </span>
        </div>

        {/* Clinical alerts */}
        <div className="space-y-1">
          {isCriticallyIll && (
            <div className="text-xs bg-red-100 text-red-700 border border-red-300 rounded px-2 py-1 font-semibold animate-pulse">
              CRITICAL — IMMEDIATE ACTION REQUIRED
            </div>
          )}
          {s.isArrested && (
            <div className="text-xs bg-red-100 text-red-700 border border-red-300 rounded px-2 py-1 font-semibold animate-pulse">
              CARDIAC ARREST — BEGIN CPR
            </div>
          )}
          {s.fasciculations && !s.isArrested && (
            <div className="text-xs bg-orange-100 text-orange-700 border border-orange-300 rounded px-2 py-1">
              Fasciculations observed
            </div>
          )}
          {s.seizures && (
            <div className="text-xs bg-red-100 text-red-700 border border-red-300 rounded px-2 py-1 animate-pulse">
              SEIZURE ACTIVITY
            </div>
          )}
          {s.cyanosis > 0.3 && (
            <div className="text-xs bg-blue-100 text-blue-700 border border-blue-300 rounded px-2 py-1">
              Visible cyanosis
            </div>
          )}
          {s.temp > 38.5 && (
            <div className="text-xs bg-red-100 text-red-700 border border-red-300 rounded px-2 py-1 font-semibold">
              Hyperthermia: {s.temp.toFixed(1)}°C
            </div>
          )}
        </div>

        {/* Procedure info */}
        {selectedScenario && (
          <div className="text-xs text-gray-500 border-t border-gray-200 pt-2">
            <div className="font-medium text-gray-600">{selectedScenario.patientInfo.procedure}</div>
            <div>ASA {selectedScenario.patientInfo.asa} · Wt {selectedScenario.patientInfo.weight}kg · Ht {selectedScenario.patientInfo.height}cm</div>
            {selectedScenario.patientInfo.allergies[0] !== 'NKDA' && (
              <div className="text-red-600 font-semibold">Allx: {selectedScenario.patientInfo.allergies.join(', ')}</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
