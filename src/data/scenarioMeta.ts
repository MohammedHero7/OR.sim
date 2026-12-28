import { Scenario, ScenarioCategory } from '../types';

// ─── Channel system ─────────────────────────────────────────────────────────
// Each category maps to a real patient-monitor channel: its colour and its
// waveform are the ones a trainee would see on the screen for that organ
// system, in a shade dark enough to read as text on white. Shared by the case library and the scenario builder so a case looks
// the same while it is being authored as it does once published.

export const CATEGORY_LABELS: Record<ScenarioCategory, string> = {
  airway: 'Airway / Respiratory',
  cardiovascular: 'Cardiovascular',
  metabolic: 'Metabolic',
  neuro: 'Neurological',
  routine: 'Routine',
};

export interface Channel {
  color: string;       // monitor channel colour
  dim: string;         // same colour at low alpha for fills/borders
  path: string;        // waveform path, viewBox 0 0 240 28
  label: string;       // what the waveform actually is
}

export const CHANNELS: Record<ScenarioCategory, Channel> = {
  // SpO₂ plethysmograph — cyan
  airway: {
    color: '#0B7A9E',
    dim: 'rgba(11,122,158,',
    path: 'M0,22 C8,22 10,6 18,6 C24,6 24,14 28,14 C32,14 32,10 36,12 C42,16 46,22 60,22 C68,22 70,6 78,6 C84,6 84,14 88,14 C92,14 92,10 96,12 C102,16 106,22 120,22 C128,22 130,6 138,6 C144,6 144,14 148,14 C152,14 152,10 156,12 C162,16 166,22 180,22 C188,22 190,6 198,6 C204,6 204,14 208,14 C212,14 212,10 216,12 C222,16 226,22 240,22',
    label: 'SpO₂ pleth',
  },
  // Arterial pressure wave — red
  cardiovascular: {
    color: '#BE1E2D',
    dim: 'rgba(190,30,45,',
    path: 'M0,23 L6,23 C10,23 11,5 16,5 C21,5 22,15 26,15 C29,15 29,11 32,13 C37,17 42,22 56,23 L66,23 C70,23 71,5 76,5 C81,5 82,15 86,15 C89,15 89,11 92,13 C97,17 102,22 116,23 L126,23 C130,23 131,5 136,5 C141,5 142,15 146,15 C149,15 149,11 152,13 C157,17 162,22 176,23 L186,23 C190,23 191,5 196,5 C201,5 202,15 206,15 C209,15 209,11 212,13 C217,17 222,22 236,23 L240,23',
    label: 'ABP',
  },
  // Capnograph plateau — amber
  metabolic: {
    color: '#8A5800',
    dim: 'rgba(138,88,0,',
    path: 'M0,24 L18,24 L24,7 L52,5 L58,24 L78,24 L84,7 L112,5 L118,24 L138,24 L144,7 L172,5 L178,24 L198,24 L204,7 L232,5 L240,8',
    label: 'EtCO₂',
  },
  // Processed EEG — violet
  neuro: {
    color: '#6B46C1',
    dim: 'rgba(107,70,193,',
    path: 'M0,14 L8,12 L14,18 L20,8 L26,16 L32,11 L40,19 L46,9 L52,15 L60,12 L66,20 L72,7 L80,14 L86,17 L92,10 L100,16 L106,8 L114,18 L120,13 L128,9 L134,19 L140,12 L148,16 L154,7 L162,15 L168,11 L176,18 L182,9 L190,14 L196,19 L204,8 L210,16 L218,12 L224,17 L232,10 L240,14',
    label: 'EEG',
  },
  // Normal sinus ECG — green
  routine: {
    color: '#17794A',
    dim: 'rgba(23,121,74,',
    path: 'M0,16 L22,16 L26,13 L30,16 L40,16 L43,16 L45,4 L47,25 L49,16 L56,16 L60,12 L64,16 L82,16 L86,13 L90,16 L100,16 L103,16 L105,4 L107,25 L109,16 L116,16 L120,12 L124,16 L142,16 L146,13 L150,16 L160,16 L163,16 L165,4 L167,25 L169,16 L176,16 L180,12 L184,16 L202,16 L206,13 L210,16 L220,16 L223,16 L225,4 L227,25 L229,16 L236,16 L240,16',
    label: 'ECG II',
  },
};

export const CUSTOM_CHANNEL: Channel = CHANNELS.routine;

// Alarm-priority convention: low / medium / high
export const DIFFICULTY: Record<Scenario['difficulty'], { bars: number; color: string; label: string }> = {
  beginner: { bars: 1, color: '#17794A', label: 'Beginner' },
  intermediate: { bars: 2, color: '#8A5800', label: 'Intermediate' },
  advanced: { bars: 3, color: '#BE1E2D', label: 'Advanced' },
};

export const CATEGORY_ORDER: ScenarioCategory[] = ['routine', 'airway', 'cardiovascular', 'metabolic', 'neuro'];
