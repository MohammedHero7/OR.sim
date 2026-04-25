import { useEffect, useState } from 'react';
import { useSim } from '../../context/SimulationContext';

/* ============================================================================
 * EDIT GUIDE — How to change the avatar shape
 * ----------------------------------------------------------------------------
 * The avatar is one big inline <svg viewBox="0 0 180 300"> below. SVG units
 * (NOT pixels) — the coordinate system goes from (0,0) top-left to (180,300)
 * bottom-right. The width/height props on the <svg> tag scale that to pixels.
 *
 * Each body part is one or more SVG primitives. Quick reference:
 *   <ellipse cx cy rx ry />   oval (head, body, eyes, arms)
 *   <circle  cx cy r />       round dot (pupils, ECG pads, IV port)
 *   <rect    x y w h />       rectangle (neck, ETT, NIBP cuff)
 *   <path    d="M.. Q.. L.." />   curves (mouth, eyelids, hair line)
 *
 * Sections are tagged with [BODY-PART] comments below — search for them.
 * Skin colour comes from the `skinGrad` <radialGradient>; lip colour from
 * `lipColor`. Both react to cyanosis/pallor/flush state automatically.
 *
 * To use your own SVG: paste it inside the <svg viewBox="0 0 180 300"> tag,
 * keeping the viewBox the same so the bed/pillow geometry still matches.
 * Or change the viewBox + the width/height props together to fit a new
 * canvas size.
 *
 * Animation: chest rise / fasciculations / seizure flash use CSS keyframes
 * defined in the <style>{`...`}</style> block at the bottom.
 * ============================================================================
 */

export default function PatientAvatar() {
  const { patientState: s, selectedScenario } = useSim();

  const isConscious = s.bis > 70 && !s.isArrested && s.status === 'alive';
  const isCriticallyIll = s.spo2 < 88 || (s.bpSys > 0 && s.bpSys < 70) || s.isArrested;
  const cyanosis = Math.min(1, s.cyanosis);
  const pallor = Math.min(1, s.pallor);
  const flush = Math.min(1, s.flushing);

  // Skin blending
  const baseR = 215 - pallor * 40 - cyanosis * 70 + flush * 30;
  const baseG = 175 - pallor * 30 - cyanosis * 100 + flush * 10;
  const baseB = 145 - pallor * 10 + cyanosis * 95 + flush * 10;
  const skinColor = `rgb(${Math.round(baseR)},${Math.round(baseG)},${Math.round(baseB)})`;

  const lipR = 180 - cyanosis * 140 + flush * 40;
  const lipG = 80 - cyanosis * 60;
  const lipB = 80 + cyanosis * 170;
  const lipColor = `rgb(${Math.round(lipR)},${Math.round(lipG)},${Math.round(lipB)})`;

  // HR-driven neck pulse
  const [pulse, setPulse] = useState(0);
  useEffect(() => {
    if (!s.hr || s.isArrested) { setPulse(0); return; }
    const ms = Math.max(220, 60000 / s.hr);
    const id = setInterval(() => setPulse((p) => (p + 1) % 2), ms / 2);
    return () => clearInterval(id);
  }, [s.hr, s.isArrested]);

  const breathing = !s.isApneic && !s.isArrested && s.status === 'alive';
  const breathCycle = Math.max(1.0, 60 / Math.max(s.rr, 4));
  const pupil = s.pupilSize; // mm → radius in svg units

  return (
    <div className="h-full flex flex-col bg-gradient-to-b from-slate-50 to-gray-100 border-r border-gray-200">
      {/* Header */}
      <div className="px-4 py-3 border-b border-gray-200 bg-white">
        <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wider">Patient</h2>
        {selectedScenario && (
          <p className="text-xs text-gray-500 mt-0.5 truncate">
            {selectedScenario.patientInfo.name} · {selectedScenario.patientInfo.age}yo · {selectedScenario.patientInfo.weight}kg
          </p>
        )}
      </div>

      {/* Avatar card */}
      <div className="flex-1 flex items-center justify-center p-3 overflow-hidden">
        <div className="relative">
          <svg viewBox="0 0 180 300" width="150" height="260" className="drop-shadow-lg">
            <defs>
              <radialGradient id="skinGrad" cx="50%" cy="40%" r="60%">
                <stop offset="0%" stopColor={skinColor} />
                <stop offset="100%" stopColor={`rgb(${Math.round(baseR - 20)},${Math.round(baseG - 25)},${Math.round(baseB - 15)})`} />
              </radialGradient>
              <radialGradient id="hairGrad" cx="50%" cy="50%" r="60%">
                <stop offset="0%" stopColor="#5b4030" />
                <stop offset="100%" stopColor="#2d2015" />
              </radialGradient>
              <filter id="bedShadow" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur in="SourceAlpha" stdDeviation="2" />
                <feOffset dx="0" dy="2" result="off" />
                <feComponentTransfer><feFuncA type="linear" slope="0.35" /></feComponentTransfer>
                <feMerge><feMergeNode /><feMergeNode in="SourceGraphic" /></feMerge>
              </filter>
            </defs>

            {/* [BODY-PART: BED] sheet + seam */}
            <rect x="0" y="230" width="180" height="70" fill="#dbe2ea" />
            <line x1="0" y1="232" x2="180" y2="232" stroke="#b9c3cf" strokeWidth="1" />

            {/* [BODY-PART: PILLOW] under head */}
            <ellipse cx="90" cy="55" rx="58" ry="22" fill="#f5f5f5" stroke="#d5d9de" strokeWidth="1" />

            {/* [BODY-PART: ARMS] left/right — angled with rotate() */}
            <ellipse cx="135" cy="210" rx="14" ry="48" fill="url(#skinGrad)" transform="rotate(10, 135, 210)" />
            <ellipse cx="45" cy="210" rx="14" ry="48" fill="url(#skinGrad)" transform="rotate(-10, 45, 210)" />

            {/* [BODY-PART: TORSO] main body ellipse — rx=width, ry=height */}
            <ellipse cx="90" cy="210" rx="46" ry="70" fill="url(#skinGrad)" />

            {/* [BODY-PART: CHEST] rises with breath via chestRise keyframes */}
            <ellipse
              cx="90" cy="180" rx="38" ry="30"
              fill="url(#skinGrad)"
              style={{
                animation: breathing ? `chestRise ${breathCycle}s ease-in-out infinite` : 'none',
                transformOrigin: '90px 180px',
              }}
            />
            {/* ECG pads */}
            <circle cx="75" cy="175" r="3" fill="#e5e7eb" stroke="#888" />
            <circle cx="105" cy="175" r="3" fill="#e5e7eb" stroke="#888" />
            <circle cx="90" cy="205" r="3" fill="#e5e7eb" stroke="#888" />

            {/* [BODY-PART: NECK] rectangle */}
            <rect x="75" y="120" width="30" height="22" fill="url(#skinGrad)" />
            {/* Carotid pulse indicator */}
            <circle
              cx="78" cy="132" r={pulse ? 2.6 : 2}
              fill={s.isArrested ? '#c0c0c0' : '#e01b1b'}
              opacity={pulse ? 0.9 : 0.5}
              style={{ transition: 'all 120ms linear' }}
            />

            {/* [BODY-PART: HEAD] face oval — change rx/ry to widen/lengthen */}
            <ellipse cx="90" cy="90" rx="40" ry="46" fill="url(#skinGrad)" filter="url(#bedShadow)" />

            {/* [BODY-PART: HAIR] cap + bangs path */}
            <ellipse cx="90" cy="55" rx="40" ry="20" fill="url(#hairGrad)" />
            <path d="M52 60 Q90 48 128 60 L128 78 Q90 68 52 78 Z" fill="url(#hairGrad)" />

            {/* [BODY-PART: EYES] open when conscious, closed otherwise */}
            {isConscious ? (
              <g>
                <ellipse cx="73" cy="87" rx="9" ry="7" fill="white" />
                <ellipse cx="107" cy="87" rx="9" ry="7" fill="white" />
                <circle cx="74" cy="87" r={Math.max(2.5, pupil * 0.9)} fill="#2c4a8c" />
                <circle cx="108" cy="87" r={Math.max(2.5, pupil * 0.9)} fill="#2c4a8c" />
                <circle cx="74" cy="87" r={Math.max(1, pupil * 0.5)} fill="black" />
                <circle cx="108" cy="87" r={Math.max(1, pupil * 0.5)} fill="black" />
                <circle cx="75.5" cy="85.5" r="1.2" fill="white" />
                <circle cx="109.5" cy="85.5" r="1.2" fill="white" />
                <path d="M64 83 Q73 77 82 83" fill="none" stroke="#3a2d22" strokeWidth="1.5" />
                <path d="M98 83 Q107 77 116 83" fill="none" stroke="#3a2d22" strokeWidth="1.5" />
              </g>
            ) : (
              <g>
                <path d="M64 88 Q73 94 82 88" fill={skinColor} stroke="#8e6a55" strokeWidth="1.5" />
                <path d="M98 88 Q107 94 116 88" fill={skinColor} stroke="#8e6a55" strokeWidth="1.5" />
                {/* Eyelashes */}
                {[66, 73, 80, 100, 107, 114].map((x, i) => (
                  <line key={i} x1={x} y1={88} x2={x - 1 + (i % 2)} y2={84} stroke="#3a2d22" strokeWidth="1" />
                ))}
              </g>
            )}

            {/* [BODY-PART: NOSE] bridge curve + 2 nostril ellipses */}
            <path d="M87 99 Q90 108 93 99" fill="none" stroke="#9b7c63" strokeWidth="1.5" />
            <ellipse cx="84" cy="106" rx="3" ry="2" fill="none" stroke="#9b7c63" strokeWidth="1" />
            <ellipse cx="96" cy="106" rx="3" ry="2" fill="none" stroke="#9b7c63" strokeWidth="1" />

            {/* [BODY-PART: MOUTH] lip arcs — colour reacts to cyanosis */}
            <path d="M76 116 Q90 124 104 116" fill="none" stroke={lipColor} strokeWidth="2.5" strokeLinecap="round" />
            <path d="M76 116 Q83 112 90 114 Q97 112 104 116" fill="none" stroke={lipColor} strokeWidth="1.5" strokeLinecap="round" />

            {/* Sweat beads */}
            {s.sweating && (
              <g>
                <ellipse cx="68" cy="64" rx="2" ry="3" fill="#6fc3ff" opacity="0.8" />
                <ellipse cx="112" cy="65" rx="2" ry="3" fill="#6fc3ff" opacity="0.8" />
                <ellipse cx="90" cy="58" rx="1.8" ry="2.4" fill="#6fc3ff" opacity="0.7" />
                <ellipse cx="83" cy="126" rx="1.5" ry="2" fill="#6fc3ff" opacity="0.7" />
              </g>
            )}

            {/* Fasciculation twitches */}
            {s.fasciculations && (
              <g>
                <line x1="68" y1="200" x2="76" y2="196" stroke="rgba(255,180,0,0.85)" strokeWidth="2"
                  style={{ animation: 'fascic 0.12s steps(1) infinite' }} />
                <line x1="110" y1="198" x2="118" y2="204" stroke="rgba(255,180,0,0.85)" strokeWidth="2"
                  style={{ animation: 'fascic 0.1s steps(1) infinite alternate' }} />
                <line x1="86" y1="220" x2="94" y2="224" stroke="rgba(255,180,0,0.85)" strokeWidth="2"
                  style={{ animation: 'fascic 0.15s steps(1) infinite' }} />
              </g>
            )}

            {/* Seizure overlay */}
            {s.seizures && (
              <rect x="0" y="0" width="180" height="300" fill="rgba(255,0,0,0.06)"
                style={{ animation: 'seizureFlash 0.18s steps(1) infinite' }} />
            )}

            {/* Oxygen mask */}
            {s.isMasked && (
              <g>
                <ellipse cx="90" cy="108" rx="32" ry="22" fill="rgba(150,200,255,0.35)" stroke="rgba(100,180,255,0.8)" strokeWidth="2" />
                <path d="M58 108 L20 100" stroke="#a0c8ff" strokeWidth="3" fill="none" />
              </g>
            )}

            {/* ETT */}
            {s.isIntubated && (
              <g>
                <rect x="85" y="118" width="10" height="40" rx="4" fill="#ffffff" stroke="#888" strokeWidth="1.2" />
                <rect x="82" y="154" width="16" height="7" rx="3" fill="#d0d0d0" />
                <line x1="90" y1="161" x2="90" y2="180" stroke="#c0c0c0" strokeWidth="3.5" />
                {/* Ventilator tubing */}
                {s.isVentilating && (
                  <path d="M90 180 Q130 185 150 195" stroke="#2e86c1" strokeWidth="4" fill="none" strokeLinecap="round" />
                )}
                {/* Capnograph sampling line */}
                <path d="M95 122 L155 100" stroke="#ffd54a" strokeWidth="1.5" fill="none" />
              </g>
            )}

            {/* NIBP cuff */}
            <rect x="30" y="185" width="24" height="30" rx="3" fill="#5a6f8e" opacity="0.6" stroke="#334155" strokeWidth="1" />
            <line x1="54" y1="200" x2="65" y2="195" stroke="#334155" strokeWidth="1.5" />

            {/* IV line */}
            <g>
              <circle cx="148" cy="218" r="4" fill="rgba(200,230,255,0.9)" stroke="#888" strokeWidth="1" />
              <line x1="148" y1="214" x2="148" y2="178" stroke="#cfe7ff" strokeWidth="1.5" />
              {/* drip */}
              <circle cx="148" cy={178 + ((Date.now() / 10) % 40)} r="1.2" fill="#6fc3ff" opacity="0.8" />
            </g>

            {/* Flatline overlay */}
            {s.status === 'dead' && (
              <rect x="0" y="0" width="180" height="300" fill="rgba(20,20,30,0.5)" />
            )}
          </svg>

          <style>{`
            @keyframes chestRise { 0%,100% { transform: scaleY(1); } 45% { transform: scaleY(1.08); } }
            @keyframes fascic {
              0% { opacity: 1; transform: translateX(-2px); }
              50% { opacity: 0; transform: translateX(2px); }
              100% { opacity: 1; transform: translateX(0); }
            }
            @keyframes seizureFlash { 0% { opacity: 1; } 50% { opacity: 0; } }
          `}</style>
        </div>
      </div>

      {/* Status block */}
      <div className="px-3 pb-3 space-y-2">
        {/* Vital bar */}
        <div>
          <div className="flex justify-between text-xs text-gray-500 mb-1">
            <span>SpO2</span>
            <span className={`font-bold ${s.spo2 < 90 ? 'text-red-600' : s.spo2 < 95 ? 'text-yellow-600' : 'text-green-600'}`}>
              {Math.round(s.spo2)}%
            </span>
          </div>
          <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden">
            <div className="h-full rounded-full transition-all duration-700"
              style={{
                width: `${s.spo2}%`,
                background: s.spo2 < 85 ? '#ef4444' : s.spo2 < 95 ? '#eab308' : '#22c55e',
              }}
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-xs">
          <Mini label="HR" value={s.hr ? `${s.hr}` : '--'} unit="bpm" alert={s.hr > 0 && (s.hr < 50 || s.hr > 120)} />
          <Mini label="BP" value={s.bpSys > 0 ? `${s.bpSys}/${s.bpDia}` : '--'} unit="mmHg" alert={s.bpSys > 0 && (s.bpSys < 90 || s.bpSys > 160)} />
          <Mini label="T" value={s.temp.toFixed(1)} unit="°C" alert={s.temp > 38.3 || s.temp < 35.5} />
        </div>

        {/* Alerts */}
        <div className="space-y-1">
          {isCriticallyIll && (
            <Alert tone="red" pulse>CRITICAL — IMMEDIATE ACTION</Alert>
          )}
          {s.isArrested && <Alert tone="red" pulse>CARDIAC ARREST — BEGIN CPR</Alert>}
          {s.status === 'dead' && <Alert tone="gray">DECEASED</Alert>}
          {s.seizures && <Alert tone="red" pulse>SEIZURE ACTIVITY</Alert>}
          {s.isBronchospasm && <Alert tone="red">BRONCHOSPASM · high PIP</Alert>}
          {s.cyanosis > 0.3 && <Alert tone="blue">Visible cyanosis</Alert>}
          {s.pallor > 0.3 && <Alert tone="gray">Pale · likely hypovolemic</Alert>}
          {s.flushing > 0.3 && <Alert tone="red">Flushed · histamine / anaphylaxis</Alert>}
          {s.fasciculations && !s.isArrested && <Alert tone="orange">Fasciculations</Alert>}
          {s.sweating && !s.isArrested && <Alert tone="orange">Diaphoretic</Alert>}
          {s.temp > 38.5 && <Alert tone="red">Hyperthermia {s.temp.toFixed(1)}°C</Alert>}
          {s.glucose < 70 && <Alert tone="yellow">Hypoglycemia {s.glucose} mg/dL</Alert>}
        </div>

        {selectedScenario && (
          <div className="text-xs text-gray-500 border-t border-gray-200 pt-2">
            <div className="font-medium text-gray-600 truncate">{selectedScenario.patientInfo.procedure}</div>
            <div>ASA {selectedScenario.patientInfo.asa} · Wt {selectedScenario.patientInfo.weight}kg · Ht {selectedScenario.patientInfo.height}cm</div>
            {selectedScenario.patientInfo.allergies[0] !== 'NKDA' && (
              <div className="text-red-600 font-semibold truncate">Allergy: {selectedScenario.patientInfo.allergies.join(', ')}</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Mini({ label, value, unit, alert }: { label: string; value: string; unit: string; alert?: boolean }) {
  return (
    <div className={`rounded border px-2 py-1 ${alert ? 'bg-red-50 border-red-300' : 'bg-white border-gray-200'}`}>
      <div className="text-[10px] uppercase tracking-wider text-gray-500">{label}</div>
      <div className={`font-bold text-sm tabular-nums ${alert ? 'text-red-700' : 'text-gray-800'}`}>{value}</div>
      <div className="text-[9px] text-gray-400">{unit}</div>
    </div>
  );
}

function Alert({ tone, pulse, children }: { tone: 'red' | 'yellow' | 'orange' | 'blue' | 'gray'; pulse?: boolean; children: React.ReactNode }) {
  const map = {
    red: 'bg-red-100 text-red-700 border-red-300',
    yellow: 'bg-yellow-100 text-yellow-700 border-yellow-300',
    orange: 'bg-orange-100 text-orange-700 border-orange-300',
    blue: 'bg-blue-100 text-blue-700 border-blue-300',
    gray: 'bg-gray-200 text-gray-700 border-gray-400',
  } as const;
  return (
    <div className={`text-xs rounded px-2 py-1 border font-semibold ${map[tone]} ${pulse ? 'animate-pulse' : ''}`}>
      {children}
    </div>
  );
}
