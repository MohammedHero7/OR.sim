import { Image as ImageIcon, Type, Square, LayoutPanelTop, Activity } from 'lucide-react';
import { useEditor } from '../EditorContext';
import { DynamicKind } from '../types';

interface Item { kind: DynamicKind; label: string; icon: React.ReactNode; defaults: Record<string, unknown>; }

const ITEMS: Item[] = [
  { kind: 'text',           label: 'Text label',     icon: <Type size={14} />,             defaults: { text: 'New label', fontSize: 16, color: '#ffffff' } },
  { kind: 'button',         label: 'Button',         icon: <Square size={14} />,           defaults: { text: 'Click me', background: '#2563eb', color: '#ffffff', width: 120, height: 36 } },
  { kind: 'image',          label: 'Image',          icon: <ImageIcon size={14} />,        defaults: { src: '', width: 200, height: 200 } },
  { kind: 'panel',          label: 'Panel',          icon: <LayoutPanelTop size={14} />,   defaults: { background: '#0f172a', width: 240, height: 160 } },
  { kind: 'monitor-widget', label: 'Monitor widget', icon: <Activity size={14} />,         defaults: { metric: 'hr', width: 160, height: 80, background: '#000000', color: '#22c55e' } },
];

export default function AddMenu({ onClose }: { onClose: () => void }) {
  const editor = useEditor();
  return (
    <div className="fixed top-24 left-1/2 -translate-x-1/2 z-[9999] bg-slate-900/95 backdrop-blur border border-slate-700 rounded-lg shadow-2xl py-1 w-48">
      {ITEMS.map((it) => (
        <button
          key={it.kind}
          onClick={() => { editor.createDynamic(it.kind, it.defaults); onClose(); }}
          className="w-full flex items-center gap-2 px-3 py-2 text-xs text-slate-200 hover:bg-slate-700 text-left"
        >
          {it.icon} {it.label}
        </button>
      ))}
    </div>
  );
}
