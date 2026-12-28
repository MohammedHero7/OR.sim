import { describe, expect, it } from 'vitest';
import { drugLabel } from '../data/drugLabels';
import { MEDICATIONS } from '../data/pharmacology';

describe('drugLabel', () => {
  it('colours every opioid and relaxant alike, and never leaves one plain', () => {
    for (const category of ['opioid', 'paralytic'] as const) {
      const colors = new Set(MEDICATIONS.filter((m) => m.category === category).map((m) => drugLabel(m.id).color));
      expect(colors.size).toBe(1);
      expect(colors.has('#FFFFFF')).toBe(false);
    }
  });

  it('stripes a reversal agent in the colour of the class it reverses', () => {
    expect(drugLabel('naloxone').color).toBe(drugLabel('fentanyl').color);
    expect(drugLabel('sugammadex').color).toBe(drugLabel('rocuronium').color);
    expect(drugLabel('naloxone').background.backgroundImage).toContain('repeating-linear-gradient');
  });

  it('falls back to a plain label', () => {
    expect(drugLabel('heparin').color).toBe('#FFFFFF');
  });
});
