import { useState } from 'react';
import {
  Undo2, Redo2, Save, Plus, Image as ImageIcon, Trash2, Copy, Lock, Unlock, X, Grid3x3,
} from 'lucide-react';
import { useEditor } from '../EditorContext';
import AssetManager from './AssetManager';
import AddMenu from './AddMenu';

export default function EditorToolbar() {
  const editor = useEditor();
  const [showAdd, setShowAdd] = useState(false);
  const [showAssets, setShowAssets] = useState(false);

  if (!editor.enabled) return null;
  const sel = editor.selectedId;
  const selPatch = sel ? editor.getPatch(sel) : null;
  const selLocked = !!selPatch?.locked;

  const Btn = ({ onClick, title, children, danger, disabled }: {
    onClick: () => void; title: string; children: React.ReactNode; danger?: boolean; disabled?: boolean;
  }) => (
    <button
      onClick={onClick}
      title={title}
      disabled={disabled}
      className={`flex items-center gap-1 px-2 py-1.5 rounded text-xs font-medium transition-colors disabled:opacity-30
        ${danger ? 'text-red-300 hover:bg-red-900/40' : 'text-slate-200 hover:bg-slate-700'}`}
    >
      {children}
    </button>
  );

  return (
    <>
      <div className="fixed top-14 left-1/2 -translate-x-1/2 z-[9999] bg-slate-900/95 backdrop-blur border border-slate-700 rounded-lg shadow-2xl px-2 py-1 flex items-center gap-1">
        <Btn onClick={editor.undo} title="Undo (Ctrl+Z)"><Undo2 size={14} /></Btn>
        <Btn onClick={editor.redo} title="Redo"><Redo2 size={14} /></Btn>
        <div className="w-px h-5 bg-slate-700 mx-1" />
        <Btn onClick={() => setShowAdd((s) => !s)} title="Add element"><Plus size={14} /> Add</Btn>
        <Btn onClick={() => setShowAssets(true)} title="Asset library"><ImageIcon size={14} /> Assets</Btn>
        <div className="w-px h-5 bg-slate-700 mx-1" />
        <Btn
          onClick={() => editor.setGridSnap(editor.gridSnap > 0 ? 0 : 8)}
          title="Toggle grid snap"
        >
          <Grid3x3 size={14} className={editor.gridSnap > 0 ? 'text-blue-400' : ''} />
        </Btn>
        <div className="w-px h-5 bg-slate-700 mx-1" />
        <Btn onClick={() => sel && editor.duplicateElement(sel)} title="Duplicate" disabled={!sel}><Copy size={14} /></Btn>
        <Btn
          onClick={() => sel && editor.applyPatch(sel, { locked: !selLocked })}
          title={selLocked ? 'Unlock position' : 'Lock position'}
          disabled={!sel}
        >
          {selLocked ? <Unlock size={14} /> : <Lock size={14} />}
        </Btn>
        <Btn onClick={() => sel && editor.deleteElement(sel)} title="Delete" disabled={!sel} danger><Trash2 size={14} /></Btn>
        <div className="w-px h-5 bg-slate-700 mx-1" />
        <Btn onClick={() => void editor.saveAll()} title="Save now"><Save size={14} /> Save</Btn>
        <Btn onClick={() => editor.setEnabled(false)} title="Exit edit mode"><X size={14} /></Btn>
      </div>

      {showAdd && <AddMenu onClose={() => setShowAdd(false)} />}
      {showAssets && <AssetManager onClose={() => setShowAssets(false)} />}
    </>
  );
}
