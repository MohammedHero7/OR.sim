import { Pencil } from 'lucide-react';
import { useEditor } from '../EditorContext';

export default function EditModeToggle() {
  const editor = useEditor();
  return (
    <button
      onClick={() => editor.setEnabled(!editor.enabled)}
      title={editor.enabled ? 'Exit edit mode' : 'Enter edit mode'}
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition-colors
        ${editor.enabled ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`}
    >
      <Pencil size={13} />
      {editor.enabled ? 'Editing' : 'Edit'}
    </button>
  );
}
