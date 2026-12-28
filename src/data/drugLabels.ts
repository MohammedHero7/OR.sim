import type { CSSProperties } from 'react';

// Syringe-label colours by drug class, following the user-applied label scheme
// anaesthetists already read at a glance (ISO 26825 / ASTM D4774). Reversal
// agents carry the colour of the class they reverse with white diagonal
// stripes; adrenaline and suxamethonium have their name reversed out of a black
// bar. Drugs without an assigned class colour get a plain white label.

type LabelClass =
  | 'induction' | 'benzodiazepine' | 'opioid' | 'relaxant' | 'vasopressor' | 'hypotensive'
  | 'anticholinergic' | 'betaBlocker' | 'localAnaesthetic' | 'antiemetic';

const COLORS: Record<LabelClass, string> = {
  induction: '#FFE600',
  benzodiazepine: '#FF8A1F',
  opioid: '#85C4EA',
  relaxant: '#FF7466',
  vasopressor: '#D9B8E8',
  hypotensive: '#D9B8E8',
  anticholinergic: '#9BD66B',
  betaBlocker: '#E0A878',
  localAnaesthetic: '#C3C7C9',
  antiemetic: '#F7B9A1',
};

interface LabelSpec { cls: LabelClass; striped?: boolean; blackBar?: boolean }

const LABELS: Record<string, LabelSpec> = {
  propofol: { cls: 'induction' },
  ketamine: { cls: 'induction' },
  etomidate: { cls: 'induction' },
  midazolam: { cls: 'benzodiazepine' },
  flumazenil: { cls: 'benzodiazepine', striped: true },
  fentanyl: { cls: 'opioid' },
  remifentanil: { cls: 'opioid' },
  morphine: { cls: 'opioid' },
  hydromorphone: { cls: 'opioid' },
  naloxone: { cls: 'opioid', striped: true },
  rocuronium: { cls: 'relaxant' },
  succinylcholine: { cls: 'relaxant', blackBar: true },
  vecuronium: { cls: 'relaxant' },
  cisatracurium: { cls: 'relaxant' },
  sugammadex: { cls: 'relaxant', striped: true },
  neostigmine: { cls: 'relaxant', striped: true },
  ephedrine: { cls: 'vasopressor' },
  phenylephrine: { cls: 'vasopressor' },
  epinephrine: { cls: 'vasopressor', blackBar: true },
  norepinephrine: { cls: 'vasopressor' },
  vasopressin: { cls: 'vasopressor' },
  dopamine: { cls: 'vasopressor' },
  nitroglycerin: { cls: 'hypotensive', striped: true },
  glycopyrrolate: { cls: 'anticholinergic' },
  atropine: { cls: 'anticholinergic' },
  esmolol: { cls: 'betaBlocker' },
  labetalol: { cls: 'betaBlocker' },
  lidocaine: { cls: 'localAnaesthetic' },
  ondansetron: { cls: 'antiemetic' },
};

export interface DrugLabel {
  /** Class colour, or white for drugs with no assigned class. */
  color: string;
  /** Background for the label, stripes included. */
  background: CSSProperties;
  /** Name is printed white on a black bar. */
  blackBar: boolean;
}

export function drugLabel(medId: string): DrugLabel {
  const spec = LABELS[medId];
  if (!spec) return { color: '#FFFFFF', background: { backgroundColor: '#FFFFFF' }, blackBar: false };
  const color = COLORS[spec.cls];
  return {
    color,
    background: spec.striped
      ? { backgroundImage: `repeating-linear-gradient(135deg, ${color} 0 9px, #FFFFFF 9px 15px)` }
      : { backgroundColor: color },
    blackBar: !!spec.blackBar,
  };
}
