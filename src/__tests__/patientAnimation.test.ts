import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { breathPattern, breathVolume } from '../components/patient/animation/breathing';
import { DEVICE_CLIPS, DEVICE_PROPS, SEQUENCES, deviceChange, type Device, type Sequence } from '../components/patient/animation/sequences';
import { withState } from './helpers';

interface Gltf { nodes: { name: string }[]; animations: { name: string; channels: { target: { node: number } }[] }[]; skins: { joints: number[] }[] }
const gltf = (file: string): Gltf => {
  const data = readFileSync(file);
  return JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString('utf8'));
};
const props = gltf('public/props/OR_props.glb');
const clips = gltf('public/patient/animations/PT_clips.glb');

describe('chest movement', () => {
  const still = (s: ReturnType<typeof withState>, d: Device = 'none') => breathPattern(s, d).rate === 0;

  it('stops in apnoea and arrest', () => {
    expect(still(withState({ isApneic: true, rr: 0 }))).toBe(true);
    expect(still(withState({ isArrested: true }))).toBe(true);
    expect(still(withState({ isApneic: true, rr: 0 }), 'mask')).toBe(true);
  });

  it('follows the ventilator once a tube is in', () => {
    const p = breathPattern(withState({ isApneic: true, isVentilating: true, ventRR: 18, ventIE: 3 }), 'tube');
    expect(p).toMatchObject({ source: 'ventilator', rate: 18, inspiration: 0.25 });
  });

  it('follows the bag in an apnoeic patient', () => {
    expect(breathPattern(withState({ isApneic: true, rr: 0, isMasked: true }), 'bag').source).toBe('bag');
  });

  it('moves less in bronchospasm', () => {
    const depth = (b: boolean) => breathPattern(withState({ isBronchospasm: b }), 'none').depth;
    expect(depth(true)).toBeLessThan(depth(false));
  });

  it('fills and empties without a jump', () => {
    expect(breathVolume(0, 0.33)).toBe(0);
    expect(breathVolume(0.33, 0.33)).toBeCloseTo(1, 5);
    expect(breathVolume(0.99999, 0.33)).toBeCloseTo(0, 3);
  });
});

describe('animation files', () => {
  const clipNames = new Set(props.animations.map((a) => a.name));
  const nodeNames = new Set(props.nodes.map((n) => n.name));

  it('has every clip and object the sequences use', () => {
    for (const sequence of Object.values(SEQUENCES) as Sequence[]) {
      for (const step of sequence.steps) {
        for (const c of [...(step.play ?? []), ...(step.hands ? [step.hands.clip] : [])]) expect(clipNames).toContain(c);
        for (const n of [...(step.show ?? []), ...(step.hide ?? [])]) expect(nodeNames).toContain(n);
      }
    }
    for (const c of Object.values(DEVICE_CLIPS).flat()) expect(clipNames).toContain(c);
    for (const n of Object.values(DEVICE_PROPS).flat()) expect(nodeNames).toContain(n);
  });

  it('reaches every airway device from every other', () => {
    const devices: Device[] = ['none', 'mask', 'bag', 'tube', 'cric'];
    for (const from of devices) for (const to of devices) {
      if (from === to) continue;
      const last = deviceChange(from, to).at(-1);
      expect(last, `${from} to ${to}`).toBeDefined();
      const reached = (SEQUENCES[last!] as Sequence).steps.filter((s) => s.device).at(-1)?.device;
      expect(reached, `${from} to ${to}`).toBe(to);
    }
  });

  // The promise that new patients work at once: the bones must match.
  it('only moves bones that every shipped PT patient has', () => {
    const used = new Set(clips.animations.flatMap((a) => a.channels.map((c) => clips.nodes[c.target.node].name)));
    for (const id of ['PT_AM_0', 'PT_AM_1', 'PT_AF_1', 'PT_C_1']) {
      const file = `public/patient/${id}.glb`;
      if (!existsSync(file)) continue;
      const model = gltf(file);
      const bones = new Set(model.skins.flatMap((s) => s.joints).map((i) => model.nodes[i].name));
      expect([...used].filter((b) => !bones.has(b)), id).toEqual([]);
    }
  });
});
