import React, { useEffect, useRef } from 'react';
import { useEditor } from '../EditorContext';

interface Props {
  id: string;
  defaultText: string;
  as?: keyof JSX.IntrinsicElements;
  className?: string;
  style?: React.CSSProperties;
}

export default function EditableText({ id, defaultText, as = 'span', className, style }: Props) {
  const editor = useEditor();
  const patch = editor.getPatch(id);
  const text = patch.text ?? defaultText;
  const ref = useRef<HTMLElement>(null);

  // Keep DOM in sync only when not actively focused (prevents caret jump while typing).
  useEffect(() => {
    if (ref.current && document.activeElement !== ref.current) {
      if (ref.current.textContent !== text) ref.current.textContent = text;
    }
  }, [text]);

  const styleResolved: React.CSSProperties = {
    color: patch.color,
    fontSize: patch.fontSize ? `${patch.fontSize}px` : undefined,
    fontFamily: patch.fontFamily,
    fontWeight: patch.fontWeight as number | undefined,
    background: patch.background,
    outline: editor.enabled ? '1px dashed rgba(59,130,246,0.4)' : undefined,
    cursor: editor.enabled ? 'text' : undefined,
    ...style,
  };

  const Tag = as as 'span';
  return (
    <Tag
      ref={ref as React.Ref<HTMLSpanElement>}
      className={className}
      style={styleResolved}
      contentEditable={editor.enabled}
      suppressContentEditableWarning
      onClick={editor.enabled ? (e: React.MouseEvent) => { e.stopPropagation(); editor.setSelected(id); } : undefined}
      onBlur={editor.enabled ? (e: React.FocusEvent<HTMLElement>) => {
        const next = e.currentTarget.textContent || '';
        if (next !== text) editor.applyPatch(id, { text: next });
      } : undefined}
    >
      {text}
    </Tag>
  );
}
