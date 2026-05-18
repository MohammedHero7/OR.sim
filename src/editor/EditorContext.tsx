import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getSocket, getRoomFromUrl, getDisplayName } from '../lib/socket';
import {
  Asset, DynamicElement, DynamicKind, ElementId,
  HistoryEntry, Override, OverridePatch,
} from './types';
import {
  deleteDynamic, loadEditorSnapshot, recordAsset, saveDynamic, saveOverride, uploadAssetFile,
} from './lib/persistence';

interface EditorState {
  enabled: boolean;
  selectedId: ElementId | null;
  overrides: Map<ElementId, Override>;
  dynamics: Map<ElementId, DynamicElement>;
  assets: Asset[];
  locks: Map<ElementId, string>; // id -> holder name
  gridSnap: number; // 0 = off
}

export interface EditorAPI extends EditorState {
  setEnabled: (v: boolean) => void;
  setSelected: (id: ElementId | null) => void;
  setGridSnap: (n: number) => void;

  getPatch: (id: ElementId) => OverridePatch;
  applyPatch: (id: ElementId, patch: OverridePatch, opts?: { history?: boolean }) => void;
  removeOverride: (id: ElementId) => void;

  createDynamic: (kind: DynamicKind, props?: Partial<DynamicElement['props']>) => DynamicElement;
  updateDynamic: (id: ElementId, props: Partial<DynamicElement['props']>) => void;
  deleteElement: (id: ElementId) => void;
  duplicateElement: (id: ElementId) => void;

  uploadAsset: (file: File) => Promise<Asset>;
  replaceAsset: (elementId: ElementId, url: string) => void;

  acquireLock: (id: ElementId) => boolean;
  releaseLock: (id: ElementId) => void;
  isLockedByOther: (id: ElementId) => string | null;

  undo: () => void;
  redo: () => void;
  saveAll: () => Promise<void>;

  roomId: string;
  userName: string;
}

const EditorCtx = createContext<EditorAPI | null>(null);

export function useEditor(): EditorAPI {
  const c = useContext(EditorCtx);
  if (!c) throw new Error('useEditor must be used inside <EditorProvider>');
  return c;
}

const HISTORY_LIMIT = 50;

export function EditorProvider({ children }: { children: React.ReactNode }) {
  const roomId = useMemo(() => getRoomFromUrl(), []);
  const userName = useMemo(() => getDisplayName(), []);

  const [enabled, setEnabled] = useState(false);
  const [selectedId, setSelected] = useState<ElementId | null>(null);
  const [gridSnap, setGridSnap] = useState(0);
  const [overrides, setOverrides] = useState<Map<ElementId, Override>>(new Map());
  const [dynamics, setDynamics] = useState<Map<ElementId, DynamicElement>>(new Map());
  const [assets, setAssets] = useState<Asset[]>([]);
  const [locks, setLocks] = useState<Map<ElementId, string>>(new Map());

  const overridesRef = useRef(overrides);
  const dynamicsRef = useRef(dynamics);
  overridesRef.current = overrides;
  dynamicsRef.current = dynamics;

  const undoStack = useRef<HistoryEntry[]>([]);
  const redoStack = useRef<HistoryEntry[]>([]);
  const dirtyOverrides = useRef<Set<ElementId>>(new Set());
  const dirtyDynamics = useRef<Set<ElementId>>(new Set());

  // ---- Initial load + socket subscriptions ----------------------------------
  useEffect(() => {
    let mounted = true;
    loadEditorSnapshot(roomId).then((snap) => {
      if (!mounted) return;
      setOverrides(new Map(snap.overrides.map((o) => [o.id, o])));
      setDynamics(new Map(snap.dynamics.map((d) => [d.id, d])));
      setAssets(snap.assets);
    });

    const socket = getSocket();

    const onSnapshot = (msg: {
      overrides: Array<{ id: ElementId; patch: OverridePatch; version: number }>;
      dynamics:  Array<{ id: ElementId; kind: DynamicKind; props: Record<string, unknown>; zIndex: number }>;
      locks:     Array<{ id: ElementId; holder: string }>;
    }) => {
      if (msg.overrides?.length) {
        setOverrides((cur) => {
          const next = new Map(cur);
          for (const o of msg.overrides) {
            const existing = next.get(o.id);
            if (!existing || o.version > existing.version) {
              next.set(o.id, { id: o.id, patch: o.patch, version: o.version });
            }
          }
          return next;
        });
      }
      if (msg.dynamics?.length) {
        setDynamics((cur) => {
          const next = new Map(cur);
          for (const d of msg.dynamics) {
            next.set(d.id, { id: d.id, kind: d.kind, props: d.props as DynamicElement['props'], zIndex: d.zIndex });
          }
          return next;
        });
      }
      if (msg.locks?.length) {
        setLocks(new Map(msg.locks.map((l) => [l.id, l.holder])));
      }
    };

    const onUpdate = (msg: { id: ElementId; patch: OverridePatch; version: number }) => {
      setOverrides((cur) => {
        const next = new Map(cur);
        next.set(msg.id, { id: msg.id, patch: msg.patch, version: msg.version });
        return next;
      });
    };

    const onReject = (msg: { id: ElementId; currentPatch: OverridePatch; currentVersion: number }) => {
      setOverrides((cur) => {
        const next = new Map(cur);
        next.set(msg.id, { id: msg.id, patch: msg.currentPatch, version: msg.currentVersion });
        return next;
      });
    };

    const onCreate = (msg: { id: ElementId; kind: DynamicKind; props: DynamicElement['props']; zIndex: number }) => {
      setDynamics((cur) => {
        const next = new Map(cur);
        next.set(msg.id, msg);
        return next;
      });
    };

    const onDynUpdate = (msg: { id: ElementId; props: DynamicElement['props'] }) => {
      setDynamics((cur) => {
        const cdyn = cur.get(msg.id);
        if (!cdyn) return cur;
        const next = new Map(cur);
        next.set(msg.id, { ...cdyn, props: { ...cdyn.props, ...msg.props } });
        return next;
      });
    };

    const onDelete = (msg: { id: ElementId }) => {
      setDynamics((cur) => {
        if (!cur.has(msg.id)) return cur;
        const next = new Map(cur);
        next.delete(msg.id);
        return next;
      });
    };

    const onAssetReplace = (msg: { elementId: ElementId; url: string }) => {
      // Treat as an override patch on `src`.
      setOverrides((cur) => {
        const next = new Map(cur);
        const ex = next.get(msg.elementId);
        const version = (ex?.version || 0) + 1;
        next.set(msg.elementId, { id: msg.elementId, patch: { ...(ex?.patch || {}), src: msg.url }, version });
        return next;
      });
    };

    const onAssetAdded = (asset: Asset) => {
      setAssets((cur) => (cur.find((a) => a.id === asset.id) ? cur : [asset, ...cur]));
    };

    const onLock = (msg: { id: ElementId; holder: string }) => {
      setLocks((cur) => {
        const next = new Map(cur);
        next.set(msg.id, msg.holder);
        return next;
      });
    };

    const onUnlock = (msg: { id: ElementId }) => {
      setLocks((cur) => {
        if (!cur.has(msg.id)) return cur;
        const next = new Map(cur);
        next.delete(msg.id);
        return next;
      });
    };

    socket.on('editor:snapshot', onSnapshot);
    socket.on('editor:update', onUpdate);
    socket.on('editor:reject', onReject);
    socket.on('element:create', onCreate);
    socket.on('element:update', onDynUpdate);
    socket.on('element:delete', onDelete);
    socket.on('asset:replace', onAssetReplace);
    socket.on('asset:added', onAssetAdded);
    socket.on('editor:lock', onLock);
    socket.on('editor:unlock', onUnlock);

    return () => {
      mounted = false;
      socket.off('editor:snapshot', onSnapshot);
      socket.off('editor:update', onUpdate);
      socket.off('editor:reject', onReject);
      socket.off('element:create', onCreate);
      socket.off('element:update', onDynUpdate);
      socket.off('element:delete', onDelete);
      socket.off('asset:replace', onAssetReplace);
      socket.off('asset:added', onAssetAdded);
      socket.off('editor:lock', onLock);
      socket.off('editor:unlock', onUnlock);
    };
  }, [roomId]);

  // ---- Auto-save (debounced) ------------------------------------------------
  useEffect(() => {
    const t = setInterval(() => {
      if (!dirtyOverrides.current.size && !dirtyDynamics.current.size) return;
      void flushSave();
    }, 1500);
    return () => clearInterval(t);
  });

  const flushSave = useCallback(async () => {
    const ovIds = Array.from(dirtyOverrides.current);
    const dyIds = Array.from(dirtyDynamics.current);
    dirtyOverrides.current.clear();
    dirtyDynamics.current.clear();
    await Promise.all([
      ...ovIds.map((id) => {
        const o = overridesRef.current.get(id);
        return o ? saveOverride(roomId, id, o.patch, o.version, userName) : Promise.resolve();
      }),
      ...dyIds.map((id) => {
        const d = dynamicsRef.current.get(id);
        return d ? saveDynamic(roomId, d, userName) : Promise.resolve();
      }),
    ]);
  }, [roomId, userName]);

  // ---- API ------------------------------------------------------------------
  const getPatch = useCallback((id: ElementId): OverridePatch => {
    return overridesRef.current.get(id)?.patch || {};
  }, []);

  const applyPatch = useCallback((id: ElementId, patch: OverridePatch, opts?: { history?: boolean }) => {
    const cur = overridesRef.current.get(id);
    const before: OverridePatch = {};
    for (const k of Object.keys(patch) as (keyof OverridePatch)[]) {
      (before as Record<string, unknown>)[k as string] = (cur?.patch as Record<string, unknown> | undefined)?.[k as string];
    }
    const merged: OverridePatch = { ...(cur?.patch || {}), ...patch };
    const version = (cur?.version || 0) + 1;
    setOverrides((prev) => {
      const next = new Map(prev);
      next.set(id, { id, patch: merged, version });
      return next;
    });
    dirtyOverrides.current.add(id);

    try {
      getSocket().emit('editor:update', { id, patch, baseVersion: cur?.version || 0 });
    } catch { /* offline */ }

    if (opts?.history !== false) {
      undoStack.current.push({ id, before, after: patch });
      if (undoStack.current.length > HISTORY_LIMIT) undoStack.current.shift();
      redoStack.current = [];
    }
  }, []);

  const removeOverride = useCallback((id: ElementId) => {
    setOverrides((cur) => {
      if (!cur.has(id)) return cur;
      const next = new Map(cur);
      next.delete(id);
      return next;
    });
  }, []);

  const createDynamic = useCallback((kind: DynamicKind, props: Partial<DynamicElement['props']> = {}) => {
    const id = `dyn_${kind}_${crypto.randomUUID().slice(0, 8)}`;
    const el: DynamicElement = {
      id, kind,
      props: { x: 80, y: 80, width: 200, height: 80, ...props },
      zIndex: 100,
    };
    setDynamics((cur) => {
      const next = new Map(cur);
      next.set(id, el);
      return next;
    });
    dirtyDynamics.current.add(id);
    try { getSocket().emit('element:create', el); } catch { /* offline */ }
    setSelected(id);
    return el;
  }, []);

  const updateDynamic = useCallback((id: ElementId, props: Partial<DynamicElement['props']>) => {
    setDynamics((cur) => {
      const ex = cur.get(id);
      if (!ex) return cur;
      const next = new Map(cur);
      next.set(id, { ...ex, props: { ...ex.props, ...props } });
      return next;
    });
    dirtyDynamics.current.add(id);
    try { getSocket().emit('element:update', { id, props }); } catch { /* offline */ }
  }, []);

  const deleteElement = useCallback((id: ElementId) => {
    if (dynamicsRef.current.has(id)) {
      setDynamics((cur) => {
        const next = new Map(cur);
        next.delete(id);
        return next;
      });
      try { getSocket().emit('element:delete', { id }); } catch { /* offline */ }
      void deleteDynamic(roomId, id);
    } else {
      // For wrapped (static) elements, delete = hide via patch
      applyPatch(id, { hidden: true });
    }
    setSelected((s) => (s === id ? null : s));
  }, [applyPatch, roomId]);

  const duplicateElement = useCallback((id: ElementId) => {
    const dy = dynamicsRef.current.get(id);
    if (!dy) return;
    const clone = createDynamic(dy.kind, {
      ...dy.props,
      x: (dy.props.x || 0) + 24,
      y: (dy.props.y || 0) + 24,
    });
    setSelected(clone.id);
  }, [createDynamic]);

  const uploadAsset = useCallback(async (file: File) => {
    const { url, mime } = await uploadAssetFile(file);
    const asset = await recordAsset({ name: file.name, url, mime, roomId, uploadedBy: userName }) || {
      id: crypto.randomUUID(), name: file.name, url, mime,
    };
    setAssets((cur) => [asset, ...cur]);
    try { getSocket().emit('asset:added', asset); } catch { /* offline */ }
    return asset;
  }, [roomId, userName]);

  const replaceAsset = useCallback((elementId: ElementId, url: string) => {
    if (dynamicsRef.current.get(elementId)) {
      updateDynamic(elementId, { src: url });
    } else {
      applyPatch(elementId, { src: url });
    }
    try { getSocket().emit('asset:replace', { elementId, url }); } catch { /* offline */ }
  }, [applyPatch, updateDynamic]);

  const acquireLock = useCallback((id: ElementId) => {
    const holder = locks.get(id);
    if (holder && holder !== userName) return false;
    try { getSocket().emit('editor:lock', { id }); } catch { /* offline */ }
    return true;
  }, [locks, userName]);

  const releaseLock = useCallback((id: ElementId) => {
    try { getSocket().emit('editor:unlock', { id }); } catch { /* offline */ }
  }, []);

  const isLockedByOther = useCallback((id: ElementId): string | null => {
    const holder = locks.get(id);
    return holder && holder !== userName ? holder : null;
  }, [locks, userName]);

  const undo = useCallback(() => {
    const entry = undoStack.current.pop();
    if (!entry) return;
    redoStack.current.push(entry);
    applyPatch(entry.id, entry.before, { history: false });
  }, [applyPatch]);

  const redo = useCallback(() => {
    const entry = redoStack.current.pop();
    if (!entry) return;
    undoStack.current.push(entry);
    applyPatch(entry.id, entry.after, { history: false });
  }, [applyPatch]);

  const saveAll = useCallback(() => flushSave(), [flushSave]);

  const value: EditorAPI = {
    enabled, selectedId, overrides, dynamics, assets, locks, gridSnap,
    setEnabled, setSelected, setGridSnap,
    getPatch, applyPatch, removeOverride,
    createDynamic, updateDynamic, deleteElement, duplicateElement,
    uploadAsset, replaceAsset,
    acquireLock, releaseLock, isLockedByOther,
    undo, redo, saveAll,
    roomId, userName,
  };

  return <EditorCtx.Provider value={value}>{children}</EditorCtx.Provider>;
}
