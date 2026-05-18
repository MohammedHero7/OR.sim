import { useEditor } from '../EditorContext';

export default function GridOverlay() {
  const editor = useEditor();
  if (!editor.enabled || editor.gridSnap <= 0) return null;
  const s = editor.gridSnap;
  return (
    <div
      className="fixed inset-0 pointer-events-none z-[400]"
      style={{
        backgroundImage:
          `linear-gradient(to right, rgba(59,130,246,0.12) 1px, transparent 1px),
           linear-gradient(to bottom, rgba(59,130,246,0.12) 1px, transparent 1px)`,
        backgroundSize: `${s}px ${s}px`,
      }}
    />
  );
}
