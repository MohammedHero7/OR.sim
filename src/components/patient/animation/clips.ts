/* Loading the shared clips and turning them into changes from the rest pose. */
import {
  AdditiveAnimationBlendMode, AnimationClip, KeyframeTrack, Object3D, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack,
} from 'three';

export const PATIENT_CLIPS_URL = '/patient/animations/PT_clips.glb';
export const PROPS_URL = '/props/OR_props.glb';

/**
 * Rewrites each clip as "how far from the rest pose of the skeleton it was made
 * on". Played additively, it then works on any patient with the same bone
 * names, whatever their size or face, and clips can be layered.
 */
export function toAdditive(clips: AnimationClip[], madeOn: Object3D): Map<string, AnimationClip> {
  const nodes = new Map<string, Object3D>();
  madeOn.traverse((o) => nodes.set(o.name, o));
  const out = new Map<string, AnimationClip>();
  for (const clip of clips) {
    const tracks: KeyframeTrack[] = [];
    for (const track of clip.tracks) {
      const dot = track.name.lastIndexOf('.');
      const node = nodes.get(track.name.slice(0, dot));
      const property = track.name.slice(dot + 1);
      if (!node) continue;
      const values = new Float32Array(track.values);
      if (property === 'quaternion') {
        const undo = node.quaternion.clone().invert();
        const q = new Quaternion();
        for (let i = 0; i < values.length; i += 4) q.fromArray(values, i).premultiply(undo).normalize().toArray(values, i);
        tracks.push(new QuaternionKeyframeTrack(track.name, Array.from(track.times), Array.from(values)));
      } else if (property === 'position') {
        const v = new Vector3();
        for (let i = 0; i < values.length; i += 3) v.fromArray(values, i).sub(node.position).toArray(values, i);
        tracks.push(new VectorKeyframeTrack(track.name, Array.from(track.times), Array.from(values)));
      }
    }
    out.set(clip.name, new AnimationClip(clip.name, clip.duration, tracks, AdditiveAnimationBlendMode));
  }
  return out;
}
