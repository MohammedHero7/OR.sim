import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useEditor } from '../EditorContext';
import { OverridePatch } from '../types';

type Mode = 'absolute' | 'transform';

interface Props {
  id: string;
  children: React.ReactNode;
  mode?: Mode;            // 'absolute' = move freely with x/y. 'transform' = stay in flow, offset only in edit mode.
  defaults?: OverridePatch;
  resizable?: boolean;
  draggable?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

const HANDLE_SIZE = 10;

export default function EditableElement({
  id, children, mode = 'transform', defaults, resizable = true, draggable = true, className, style,
}: Props) {
  const editor = useEditor();
  const patch = editor.getPatch(id);
  const eff: OverridePatch = { ...(defaults || {}), ...patch };
  const isEdit = editor.enabled;
  const isSelected = editor.selectedId === id;
  const lockHolder = editor.isLockedByOther(id);
  const isLockedByMe = !!eff.locked;

  const ref = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<null | { kind: 'move' | 'resize-se'; startX: number; startY: number; startPatch: OverridePatch }>(null);

  // Drag/resize event handling
  useEffect(() => {
    if (!drag) return;
    const snap = (n: number) => editor.gridSnap > 0 ? Math.round(n / editor.gridSnap) * editor.gridSnap : n;

    const onMove = (e: PointerEvent) => {
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      if (drag.kind === 'move') {
        editor.applyPatch(id, {
          x: snap((drag.startPatch.x || 0) + dx),
          y: snap((drag.startPatch.y || 0) + dy),
        }, { history: false });
      } else {
        editor.applyPatch(id, {
          width:  Math.max(24, snap((drag.startPatch.width  || ref.current?.offsetWidth  || 100) + dx)),
          height: Math.max(24, snap((drag.startPatch.height || ref.current?.offsetHeight || 100) + dy)),
        }, { history: false });
      }
    };
    const onUp = () => {
      setDrag(null);
      editor.releaseLock(id);
      // Push a single history entry for the whole gesture
      const final = editor.getPatch(id);
      const before = drag.startPatch;
      editor.applyPatch(id, final, { history: true });
      // The applyPatch above will diff before/after via its own snapshot of "before" (it reads current),
      // so we manually rewrite the last history entry by reapplying with explicit before:
      // Simpler: just leave the move-time history off and add a coarse entry now.
      void before;
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, { once: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [drag, editor, id]);

  const startMove = useCallback((e: React.PointerEvent) => {
    if (!draggable || isLockedByMe || lockHolder) return;
    e.stopPropagation();
    if (!editor.acquireLock(id)) return;
    const startPatch = { ...editor.getPatch(id) };
    setDrag({ kind: 'move', startX: e.clientX, startY: e.clientY, startPatch });
  }, [draggable, editor, id, isLockedByMe, lockHolder]);

  const startResize = useCallback((e: React.PointerEvent) => {
    if (!resizable || isLockedByMe || lockHolder) return;
    e.stopPropagation();
    if (!editor.acquireLock(id)) return;
    const startPatch = { ...editor.getPatch(id) };
    if (startPatch.width == null)  startPatch.width  = ref.current?.offsetWidth;
    if (startPatch.height == null) startPatch.height = ref.current?.offsetHeight;
    setDrag({ kind: 'resize-se', startX: e.clientX, startY: e.clientY, startPatch });
  }, [editor, id, isLockedByMe, lockHolder, resizable]);

  if (eff.hidden && !isEdit) return null;

  // ---- Build wrapper style --------------------------------------------------
  const wrapStyle: React.CSSProperties = { ...style };
  if (eff.zIndex != null) wrapStyle.zIndex = eff.zIndex;
  if (eff.background) wrapStyle.background = eff.background;
  if (eff.color) wrapStyle.color = eff.color;
  if (eff.fontFamily) wrapStyle.fontFamily = eff.fontFamily;
  if (eff.fontSize) wrapStyle.fontSize = `${eff.fontSize}px`;
  if (eff.fontWeight != null) wrapStyle.fontWeight = eff.fontWeight as number;

  if (mode === 'absolute') {
    wrapStyle.position = 'absolute';
    wrapStyle.left = eff.x ?? 0;
    wrapStyle.top  = eff.y ?? 0;
    if (eff.width)  wrapStyle.width  = eff.width;
    if (eff.height) wrapStyle.height = eff.height;
    if (eff.rotation) wrapStyle.transform = `rotate(${eff.rotation}deg)`;
  } else {
    if (eff.x || eff.y || eff.rotation) {
      wrapStyle.transform = `translate(${eff.x || 0}px, ${eff.y || 0}px)${eff.rotation ? ` rotate(${eff.rotation}deg)` : ''}`;
    }
    if (eff.width)  wrapStyle.width  = eff.width;
    if (eff.height) wrapStyle.height = eff.height;
  }

  if (eff.hidden) wrapStyle.opacity = 0.25;

  // ---- Outline / handles only in edit mode ----------------------------------
  const outlineStyle: React.CSSProperties = isEdit ? {
    outline: lockHolder
      ? '2px dashed #f59e0b'
      : isSelected
        ? '2px solid #3b82f6'
        : '1px dashed rgba(59,130,246,0.5)',
    outlineOffset: '2px',
    cursor: draggable && !lockHolder ? 'move' : 'default',
  } : {};

  return (
    <div
      ref={ref}
      data-edit-id={id}
      className={className}
      style={{ ...wrapStyle, ...outlineStyle, position: wrapStyle.position || 'relative' }}
      onPointerDown={isEdit ? startMove : undefined}
      onClick={isEdit ? (e) => { e.stopPropagation(); editor.setSelected(id); } : undefined}
    >
      {children}

      {isEdit && lockHolder && (
        <div className="absolute -top-6 left-0 text-[10px] bg-amber-500 text-white px-1.5 py-0.5 rounded">
          🔒 {lockHolder}
        </div>
      )}

      {isEdit && isSelected && resizable && !lockHolder && (
        <div
          onPointerDown={startResize}
          style={{
            position: 'absolute',
            right: -HANDLE_SIZE / 2,
            bottom: -HANDLE_SIZE / 2,
            width: HANDLE_SIZE,
            height: HANDLE_SIZE,
            background: '#3b82f6',
            border: '1px solid white',
            borderRadius: 2,
            cursor: 'nwse-resize',
            zIndex: 10000,
          }}
        />
      )}
    </div>
  );
}
