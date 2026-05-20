import { 
  collection, 
  doc, 
  getDocs, 
  setDoc, 
  deleteDoc, 
  query, 
  where
} from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { Override, DynamicElement, Asset, OverridePatch } from '../types';

export async function loadEditorSnapshot(roomId: string): Promise<{
  overrides: Override[];
  dynamics: DynamicElement[];
  assets: Asset[];
}> {
  const empty = { overrides: [], dynamics: [], assets: [] };
  try {
    const ovrQuery = query(collection(db, 'editor_overrides'), where('room_id', '==', roomId));
    const dynQuery = query(collection(db, 'editor_dynamic_elements'), where('room_id', '==', roomId));
    const astQuery = query(collection(db, 'editor_assets'), where('room_id', 'in', [roomId, 'public']));

    const [ovrSnap, dynSnap, astSnap] = await Promise.all([
      getDocs(ovrQuery),
      getDocs(dynQuery),
      getDocs(astQuery)
    ]);

    return {
      overrides: ovrSnap.docs.map((d) => {
        const r = d.data();
        return { id: r.element_id, patch: r.patch, version: r.version };
      }),
      dynamics: dynSnap.docs.map((d) => {
        const r = d.data();
        return { id: r.element_id, kind: r.kind, props: r.props, zIndex: r.z_index };
      }),
      assets: astSnap.docs.map((d) => {
        const r = d.data();
        return { id: d.id, name: r.name, url: r.url, mime: r.mime, width: r.width, height: r.height };
      }),
    };
  } catch (error) {
    console.error('Failed to load editor snapshot:', error);
    return empty;
  }
}

export async function saveOverride(roomId: string, elementId: string, patch: OverridePatch, version: number, by?: string) {
  const id = `${roomId}_${elementId}`;
  try {
    await setDoc(doc(db, 'editor_overrides', id), {
      room_id: roomId,
      element_id: elementId,
      patch,
      version,
      updated_by: by,
      updated_at: new Date().toISOString()
    }, { merge: true });
  } catch (error) {
    console.warn('Offline or error saving override:', error);
  }
}

export async function saveDynamic(roomId: string, el: DynamicElement, by?: string) {
  const id = `${roomId}_${el.id}`;
  try {
    await setDoc(doc(db, 'editor_dynamic_elements', id), {
      room_id: roomId,
      element_id: el.id,
      kind: el.kind,
      props: el.props,
      z_index: el.zIndex,
      created_by: by,
      updated_at: new Date().toISOString()
    }, { merge: true });
  } catch (error) {
    console.warn('Offline or error saving dynamic element:', error);
  }
}

export async function deleteDynamic(roomId: string, elementId: string) {
  const id = `${roomId}_${elementId}`;
  try {
    await deleteDoc(doc(db, 'editor_dynamic_elements', id));
  } catch (error) {
    console.warn('Offline or error deleting dynamic element:', error);
  }
}

export async function recordAsset(asset: Omit<Asset, 'id'> & { roomId?: string; uploadedBy?: string }): Promise<Asset | null> {
  const id = crypto.randomUUID();
  try {
    await setDoc(doc(db, 'editor_assets', id), {
      room_id: asset.roomId || 'public',
      name: asset.name,
      url: asset.url,
      mime: asset.mime,
      width: asset.width,
      height: asset.height,
      uploaded_by: asset.uploadedBy,
      created_at: new Date().toISOString()
    });
    return { id, name: asset.name, url: asset.url, mime: asset.mime, width: asset.width, height: asset.height };
  } catch (error) {
    console.warn('Error recording asset:', error);
    return { id, name: asset.name, url: asset.url, mime: asset.mime, width: asset.width, height: asset.height };
  }
}

export async function uploadAssetFile(file: File): Promise<{ url: string; width?: number; height?: number; mime: string }> {
  // We use data URL by default since Firebase Storage is not provisioned in this tool flow
  const dataUrl = await new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = rej;
    r.readAsDataURL(file);
  });
  return { url: dataUrl, mime: file.type };
}
