import React, { useRef } from 'react';
import { useEditor } from '../EditorContext';

interface Props {
  id: string;
  defaultSrc: string;
  alt?: string;
  className?: string;
  style?: React.CSSProperties;
}

export default function EditableImage({ id, defaultSrc, alt, className, style }: Props) {
  const editor = useEditor();
  const patch = editor.getPatch(id);
  const src = patch.src || defaultSrc;
  const fileRef = useRef<HTMLInputElement>(null);

  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const asset = await editor.uploadAsset(f);
    editor.replaceAsset(id, asset.url);
    e.target.value = '';
  };

  return (
    <div
      className={`relative inline-block ${editor.enabled ? 'group' : ''} ${className || ''}`}
      style={style}
      onClick={editor.enabled ? (e) => { e.stopPropagation(); editor.setSelected(id); } : undefined}
    >
      <img
        src={src}
        alt={alt}
        style={{
          width: patch.width,
          height: patch.height,
          outline: editor.enabled ? '1px dashed rgba(59,130,246,0.5)' : undefined,
          display: 'block',
          maxWidth: '100%',
        }}
        draggable={false}
      />
      {editor.enabled && (
        <button
          onClick={(e) => { e.stopPropagation(); fileRef.current?.click(); }}
          className="absolute inset-0 m-auto w-fit h-fit opacity-0 group-hover:opacity-100 bg-blue-600 text-white text-xs px-2 py-1 rounded shadow-lg transition-opacity"
        >
          Replace
        </button>
      )}
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={onPick} />
    </div>
  );
}
