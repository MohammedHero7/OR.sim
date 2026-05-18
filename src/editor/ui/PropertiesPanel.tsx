import { useEditor } from '../EditorContext';
import { OverridePatch } from '../types';

export default function PropertiesPanel() {
  const editor = useEditor();
  if (!editor.enabled || !editor.selectedId) return null;
  const id = editor.selectedId;
  const patch = editor.getPatch(id);
  const dyn = editor.dynamics.get(id);

  const set = (k: keyof OverridePatch, v: unknown) => {
    if (dyn) editor.updateDynamic(id, { [k]: v } as Partial<typeof dyn.props>);
    else editor.applyPatch(id, { [k]: v });
  };

  const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <label className="flex items-center justify-between gap-2 text-xs">
      <span className="text-slate-400 w-20">{label}</span>
      <div className="flex-1">{children}</div>
    </label>
  );

  const num = (v: unknown) => (v == null ? '' : String(v));
  const onNum = (k: keyof OverridePatch) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const n = e.target.value === '' ? undefined : Number(e.target.value);
    set(k, n);
  };

  return (
    <div className="fixed top-14 right-3 z-[9998] w-64 bg-slate-900/95 backdrop-blur border border-slate-700 rounded-lg shadow-2xl text-slate-200">
      <div className="px-3 py-2 border-b border-slate-700 flex items-center justify-between">
        <div>
          <div className="text-xs text-slate-400">Selected</div>
          <div className="text-xs font-mono truncate" title={id}>{id}</div>
        </div>
        <button
          className="text-slate-500 hover:text-white text-lg leading-none"
          onClick={() => editor.setSelected(null)}
        >×</button>
      </div>

      <div className="p-3 space-y-2">
        <Field label="X"><input type="number" value={num((dyn?.props.x ?? patch.x))} onChange={onNum('x')} className="w-full bg-slate-800 px-2 py-1 rounded text-xs" /></Field>
        <Field label="Y"><input type="number" value={num((dyn?.props.y ?? patch.y))} onChange={onNum('y')} className="w-full bg-slate-800 px-2 py-1 rounded text-xs" /></Field>
        <Field label="Width"><input type="number" value={num((dyn?.props.width ?? patch.width))} onChange={onNum('width')} className="w-full bg-slate-800 px-2 py-1 rounded text-xs" /></Field>
        <Field label="Height"><input type="number" value={num((dyn?.props.height ?? patch.height))} onChange={onNum('height')} className="w-full bg-slate-800 px-2 py-1 rounded text-xs" /></Field>
        <Field label="Rotation"><input type="number" value={num((dyn?.props.rotation ?? patch.rotation))} onChange={onNum('rotation')} className="w-full bg-slate-800 px-2 py-1 rounded text-xs" /></Field>

        <div className="h-px bg-slate-700 my-2" />

        <Field label="Text">
          <input
            type="text"
            value={String((dyn?.props.text ?? patch.text) ?? '')}
            onChange={(e) => set('text', e.target.value)}
            className="w-full bg-slate-800 px-2 py-1 rounded text-xs"
          />
        </Field>
        <Field label="Color">
          <input
            type="color"
            value={String(patch.color ?? '#ffffff')}
            onChange={(e) => set('color', e.target.value)}
            className="w-full h-7 bg-slate-800 rounded cursor-pointer"
          />
        </Field>
        <Field label="Background">
          <input
            type="color"
            value={String(patch.background ?? '#1e293b')}
            onChange={(e) => set('background', e.target.value)}
            className="w-full h-7 bg-slate-800 rounded cursor-pointer"
          />
        </Field>
        <Field label="Font size">
          <input type="number" value={num(patch.fontSize)} onChange={onNum('fontSize')} className="w-full bg-slate-800 px-2 py-1 rounded text-xs" />
        </Field>
        <Field label="Font family">
          <select
            value={String(patch.fontFamily ?? '')}
            onChange={(e) => set('fontFamily', e.target.value || undefined)}
            className="w-full bg-slate-800 px-2 py-1 rounded text-xs"
          >
            <option value="">(default)</option>
            <option value="Inter, system-ui, sans-serif">Inter</option>
            <option value="Roboto, sans-serif">Roboto</option>
            <option value="ui-monospace, monospace">Monospace</option>
            <option value="Georgia, serif">Georgia</option>
          </select>
        </Field>
        <Field label="Z-index"><input type="number" value={num(patch.zIndex)} onChange={onNum('zIndex')} className="w-full bg-slate-800 px-2 py-1 rounded text-xs" /></Field>

        <div className="h-px bg-slate-700 my-2" />
        <div className="flex gap-2">
          <button
            onClick={() => set('hidden', !patch.hidden)}
            className="flex-1 text-xs bg-slate-800 hover:bg-slate-700 py-1.5 rounded"
          >{patch.hidden ? 'Show' : 'Hide'}</button>
          <button
            onClick={() => editor.deleteElement(id)}
            className="flex-1 text-xs bg-red-900/60 hover:bg-red-800 py-1.5 rounded"
          >Delete</button>
        </div>
      </div>
    </div>
  );
}
