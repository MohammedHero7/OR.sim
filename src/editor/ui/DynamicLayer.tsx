import { useEditor } from '../EditorContext';
import { useSim } from '../../context/SimulationContext';
import EditableElement from '../wrappers/EditableElement';
import { DynamicElement } from '../types';

export default function DynamicLayer() {
  const editor = useEditor();
  const items = Array.from(editor.dynamics.values());
  if (items.length === 0) return null;
  return (
    <div className="fixed inset-0 pointer-events-none z-[500]">
      {items.map((el) => (
        <div key={el.id} className="pointer-events-auto absolute" style={{ left: 0, top: 0 }}>
          <EditableElement id={el.id} mode="absolute" defaults={el.props}>
            <DynamicRenderer el={el} />
          </EditableElement>
        </div>
      ))}
    </div>
  );
}

function DynamicRenderer({ el }: { el: DynamicElement }) {
  const editor = useEditor();
  const live = editor.dynamics.get(el.id) || el;
  const p = live.props;

  switch (live.kind) {
    case 'text':
      return (
        <div
          contentEditable={editor.enabled}
          suppressContentEditableWarning
          onBlur={(e) => editor.updateDynamic(el.id, { text: e.currentTarget.textContent || '' })}
          style={{
            color: p.color as string, fontSize: p.fontSize as number,
            fontFamily: p.fontFamily as string, fontWeight: p.fontWeight as number,
            background: p.background as string, padding: 4, minWidth: 40, minHeight: 20,
          }}
        >
          {(p.text as string) || ''}
        </div>
      );

    case 'button':
      return (
        <button
          style={{
            width: '100%', height: '100%',
            background: (p.background as string) || '#2563eb',
            color: (p.color as string) || '#fff',
            fontSize: (p.fontSize as number) || 14,
            fontFamily: p.fontFamily as string,
            borderRadius: 6,
          }}
          onClick={(e) => { if (editor.enabled) e.preventDefault(); }}
        >
          {(p.text as string) || 'Button'}
        </button>
      );

    case 'image':
      return p.src
        ? <img src={p.src as string} style={{ width: '100%', height: '100%', objectFit: 'contain' }} draggable={false} />
        : <div className="w-full h-full bg-slate-800 text-slate-400 flex items-center justify-center text-xs">No image — open Assets</div>;

    case 'panel':
      return <div style={{ width: '100%', height: '100%', background: (p.background as string) || '#0f172a', borderRadius: 8 }} />;

    case 'monitor-widget':
      return <MonitorWidget metric={(p.metric as string) || 'hr'} background={p.background as string} color={p.color as string} fontSize={p.fontSize as number} />;
  }
}

function MonitorWidget({ metric, background, color, fontSize }: {
  metric: string; background?: string; color?: string; fontSize?: number;
}) {
  const { patientState } = useSim();
  const value: string | number = (() => {
    switch (metric) {
      case 'hr':    return patientState.hr;
      case 'spo2':  return patientState.spo2;
      case 'etco2': return patientState.etco2;
      case 'rr':    return patientState.rr;
      case 'bis':   return patientState.bis;
      case 'temp':  return patientState.temp.toFixed(1);
      case 'bp':    return `${patientState.bpSys}/${patientState.bpDia}`;
      default:      return '--';
    }
  })();
  return (
    <div
      style={{
        width: '100%', height: '100%', background: background || '#000',
        color: color || '#22c55e', display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', borderRadius: 6,
        fontFamily: 'ui-monospace, monospace',
      }}
    >
      <div style={{ fontSize: 10, opacity: 0.7, textTransform: 'uppercase' }}>{metric}</div>
      <div style={{ fontSize: fontSize || 32, fontWeight: 700, lineHeight: 1 }}>{value}</div>
    </div>
  );
}
