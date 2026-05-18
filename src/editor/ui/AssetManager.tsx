import { useRef } from 'react';
import { Upload, X } from 'lucide-react';
import { useEditor } from '../EditorContext';

export default function AssetManager({ onClose }: { onClose: () => void }) {
  const editor = useEditor();
  const fileRef = useRef<HTMLInputElement>(null);

  const onUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    for (const f of files) await editor.uploadAsset(f);
    e.target.value = '';
  };

  const handleSelectAsset = (url: string) => {
    if (editor.selectedId) {
      editor.replaceAsset(editor.selectedId, url);
    } else {
      // Drop a new image element with this asset
      editor.createDynamic('image', { src: url, width: 200, height: 200 });
    }
  };

  return (
    <div className="fixed inset-0 z-[10000] bg-black/60 backdrop-blur-sm flex items-center justify-center" onClick={onClose}>
      <div
        className="bg-slate-900 border border-slate-700 rounded-xl shadow-2xl w-[640px] max-h-[80vh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-700 flex items-center justify-between text-slate-200">
          <div className="font-semibold text-sm">Asset Library</div>
          <button onClick={onClose} className="text-slate-500 hover:text-white"><X size={16} /></button>
        </div>

        <div className="px-4 py-3 border-b border-slate-700 flex items-center gap-3">
          <button
            onClick={() => fileRef.current?.click()}
            className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 rounded text-sm font-medium"
          >
            <Upload size={14} /> Upload
          </button>
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={onUpload} />
          <div className="text-xs text-slate-400">{editor.assets.length} asset(s)</div>
        </div>

        <div className="p-4 overflow-y-auto grid grid-cols-4 gap-3">
          {editor.assets.length === 0 && (
            <div className="col-span-4 text-center text-slate-500 text-sm py-12">
              No assets yet. Upload an image to get started.
            </div>
          )}
          {editor.assets.map((a) => (
            <button
              key={a.id}
              onClick={() => { handleSelectAsset(a.url); onClose(); }}
              className="aspect-square bg-slate-800 hover:ring-2 hover:ring-blue-500 rounded overflow-hidden flex items-center justify-center"
              title={a.name}
            >
              <img src={a.url} alt={a.name} className="max-w-full max-h-full object-contain" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
