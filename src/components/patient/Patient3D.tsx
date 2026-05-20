/* Patient3D placeholder.
 *
 * The full 3D avatar lives behind Batch D in PLANCHECK.md and is currently
 * skipped per user direction.  This stub renders a static silhouette so the
 * surrounding PatientAvatar status block keeps working.  When Batch D is
 * resumed, restore the React-Three-Fiber implementation here.
 */

import { useSim } from '../../context/SimulationContext';

export default function Patient3D({ className }: { className?: string }) {
  const { patientState: s } = useSim();

  // Skin / cyanosis tint driven by current state so the panel still
  // communicates something useful without a real 3D scene.
  const cyanosis = Math.max(0, Math.min(1, s.cyanosis));
  const pallor = Math.max(0, Math.min(1, s.pallor));
  const flushing = Math.max(0, Math.min(1, s.flushing));

  // Blend toward blue (cyanosis), grey (pallor), or red (flushing).
  const r = Math.round(232 - pallor * 60 + flushing * 20 - cyanosis * 60);
  const g = Math.round(196 - pallor * 40 - cyanosis * 30 - flushing * 10);
  const b = Math.round(176 - pallor * 30 + cyanosis * 60 - flushing * 30);
  const skin = `rgb(${r}, ${g}, ${b})`;

  return (
    <div
      className={className}
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 12,
      }}
    >
      <svg viewBox="0 0 160 320" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
        {/* OR bed */}
        <rect x="6" y="280" width="148" height="14" rx="4" fill="#3b3f47" />
        <rect x="14" y="50" width="132" height="232" rx="14" fill="#1f2937" opacity="0.18" />
        <rect x="20" y="56" width="120" height="220" rx="10" fill="#e5e7eb" />

        {/* Pillow */}
        <ellipse cx="80" cy="60" rx="40" ry="10" fill="#cbd5e1" />

        {/* Head */}
        <circle cx="80" cy="58" r="22" fill={skin} stroke="#7a5f4a" strokeWidth="0.5" />

        {/* Eyes */}
        {s.bis > 70 ? (
          <>
            <circle cx="72" cy="56" r="2" fill="#222" />
            <circle cx="88" cy="56" r="2" fill="#222" />
          </>
        ) : (
          <>
            <line x1="69" y1="56" x2="75" y2="56" stroke="#666" strokeWidth="1.4" strokeLinecap="round" />
            <line x1="85" y1="56" x2="91" y2="56" stroke="#666" strokeWidth="1.4" strokeLinecap="round" />
          </>
        )}

        {/* Mouth — ETT or O2 mask if airway active */}
        {s.isIntubated ? (
          <>
            <rect x="76" y="68" width="8" height="20" rx="2" fill="#fef3c7" stroke="#92400e" />
            <rect x="76" y="84" width="8" height="6" fill="#fbbf24" />
          </>
        ) : s.isMasked ? (
          <ellipse cx="80" cy="72" rx="14" ry="8" fill="#dbeafe" stroke="#1e40af" strokeWidth="0.8" opacity="0.9" />
        ) : (
          <line x1="74" y1="68" x2="86" y2="68" stroke="#7a5f4a" strokeWidth="1.2" strokeLinecap="round" />
        )}

        {/* Neck */}
        <rect x="72" y="78" width="16" height="14" fill={skin} />

        {/* Hospital gown — torso */}
        <path d="M40 92 L120 92 L130 200 L30 200 Z" fill="#bfdbfe" stroke="#1d4ed8" strokeWidth="0.5" opacity="0.85" />

        {/* Chest rise — subtle scale animation could be added; static for now */}

        {/* Arms */}
        <rect x="20" y="96" width="22" height="100" rx="8" fill={skin} />
        <rect x="118" y="96" width="22" height="100" rx="8" fill={skin} />

        {/* Hands */}
        <circle cx="31" cy="200" r="9" fill={skin} />
        <circle cx="129" cy="200" r="9" fill={skin} />

        {/* Sheet over legs */}
        <rect x="32" y="200" width="96" height="80" rx="6" fill="#cbd5e1" />

        {/* Feet */}
        <ellipse cx="60" cy="284" rx="9" ry="5" fill={skin} />
        <ellipse cx="100" cy="284" rx="9" ry="5" fill={skin} />

        {/* Status overlays */}
        {s.isArrested && (
          <text x="80" y="160" fontSize="14" textAnchor="middle" fill="#dc2626" fontWeight="bold">
            ARREST
          </text>
        )}
        {s.fasciculations && (
          <text x="80" y="180" fontSize="9" textAnchor="middle" fill="#ea580c">
            fasciculations
          </text>
        )}
        {s.isBronchospasm && (
          <text x="80" y="120" fontSize="9" textAnchor="middle" fill="#b91c1c">
            ↑PIP
          </text>
        )}
        {s.isLaryngospasm && (
          <text x="80" y="86" fontSize="9" textAnchor="middle" fill="#b91c1c">
            laryngospasm
          </text>
        )}
        {s.sweating && (
          <>
            <circle cx="68" cy="48" r="1.5" fill="#60a5fa" opacity="0.8" />
            <circle cx="92" cy="50" r="1.5" fill="#60a5fa" opacity="0.8" />
          </>
        )}
      </svg>
    </div>
  );
}
