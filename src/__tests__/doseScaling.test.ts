import { describe, expect, it } from 'vitest';
import { ageSensitivity, scaleDrugEffect } from '../engine/doseScaling';
import { getMedById } from '../data/pharmacology';
import { baseState } from './helpers';

const propofol = () => getMedById('propofol')!.effects(baseState, 'slow', 1);

describe('scaleDrugEffect', () => {
  it('dose 1 leaves the effect unchanged', () => {
    const full = propofol();
    const scaled = scaleDrugEffect(baseState, full, 1);
    expect(scaled.bis).toBeCloseTo(full.bis!);
    expect(scaled.bpSys).toBeCloseTo(full.bpSys!);
  });

  it('half dose gives about half the BP drop', () => {
    const full = propofol();
    const half = scaleDrugEffect(baseState, full, 0.5);
    const fullDrop = baseState.bpSys - full.bpSys!;
    expect(baseState.bpSys - half.bpSys!).toBeCloseTo(fullDrop / 2);
  });

  it('dose 0 changes nothing numeric', () => {
    const zero = scaleDrugEffect(baseState, propofol(), 0);
    expect(zero.bis).toBe(baseState.bis);
    expect(zero.bpSys).toBe(baseState.bpSys);
  });

  it('sub-clinical dose does not cause apnea', () => {
    expect(scaleDrugEffect(baseState, propofol(), 0.25).isApneic).toBeUndefined();
    expect(scaleDrugEffect(baseState, propofol(), 1).isApneic).toBe(true);
  });

  it('half-dose rocuronium gives a partial block, not full', () => {
    const roc = getMedById('rocuronium')!.effects(baseState, 'slow', 1);
    const half = scaleDrugEffect(baseState, roc, 0.5);
    expect(half.tof).toBe(2);
  });

  it('over-dose cannot push vitals past physiological bounds', () => {
    const remi = getMedById('remifentanil')!.effects(baseState, 'fast', 1);
    const big = scaleDrugEffect(baseState, remi, 3);
    expect(big.bpSys!).toBeGreaterThanOrEqual(30);
    expect(big.hr!).toBeGreaterThanOrEqual(20);
  });

  it('bad dose values fall back to the standard dose', () => {
    expect(scaleDrugEffect(baseState, propofol(), NaN).bis).toBeCloseTo(propofol().bis!);
  });
});

describe('ageSensitivity', () => {
  it('increases for elderly on sedatives/opioids only', () => {
    expect(ageSensitivity(40, 'induction')).toBe(1);
    expect(ageSensitivity(70, 'induction')).toBe(1.25);
    expect(ageSensitivity(85, 'opioid')).toBe(1.5);
    expect(ageSensitivity(85, 'vasopressor')).toBe(1);
  });
});
